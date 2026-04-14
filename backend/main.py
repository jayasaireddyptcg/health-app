"""
Prāna Health — Main Application
All routes in one file. Clean. Lean. Ships.
"""
import uuid, logging
from datetime import datetime, timedelta, date
import json
from contextlib import asynccontextmanager
from typing import Optional
from uuid import UUID

from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, BackgroundTasks, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select, func, case
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from auth_refresh import (
    COOKIE_NAME as REFRESH_COOKIE_NAME,
    attach_refresh_cookie,
    clear_refresh_cookie,
    create_refresh_session,
    refresh_count_last_hour,
    resolve_refresh_session,
    revoke_session,
)
from config import get_settings
from db import (
    get_db, init_db, engine, async_session,
    User, Lab, Subscription, Order, Report, Biomarker, Insight, AuditLog,
    Role, Plan, SubStatus, OrderStatus, DrawType, BmStatus, Severity,
)
from services import (
    hash_pw, verify_pw, create_token, decode_token, authenticate, get_user_by_email,
    get_user_by_phone,
    find_nearby_labs, auto_assign_lab, process_report,
)
from virus_scan import VirusScanError, scan_pdf_bytes
from rate_limit import assert_refresh_ip_rate

from payments.razorpay import (
    apply_subscription_webhook_event,
    apply_order_payment_webhook_event,
    create_razorpay_booking_order,
    create_razorpay_subscription,
    verify_webhook_signature,
)

s = get_settings()
security = HTTPBearer(auto_error=False)
log = logging.getLogger("prana")
logging.basicConfig(level=logging.DEBUG if s.DEBUG else logging.INFO, format="%(asctime)s | %(levelname)-8s | %(message)s")

PLAN_PRICING = {Plan.ANNUAL: {"amount": 1999, "draws": 1}, Plan.BIANNUAL: {"amount": 3499, "draws": 2}}


# ── Lifespan ──
@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info(f"🏥 Starting {s.APP_NAME} | AI={'ON' if s.GCP_PROJECT_ID else 'MOCK'}")
    await init_db()
    yield
    await engine.dispose()

app = FastAPI(title=s.APP_NAME, version="1.0.0", docs_url="/api/docs", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=s.cors_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


# ═══════════════════════════════════════════
# AUTH DEPENDENCY
# ═══════════════════════════════════════════

async def current_user(creds: Optional[HTTPAuthorizationCredentials] = Depends(security), db: AsyncSession = Depends(get_db)) -> User:
    if not creds:
        raise HTTPException(401, "Auth required")
    try:
        payload = decode_token(creds.credentials)
    except ValueError as e:
        raise HTTPException(401, str(e))
    if payload.get("type") != "access":
        raise HTTPException(401, "Invalid token type")
    user = await db.get(User, UUID(payload["sub"]))
    if not user or not user.is_active:
        raise HTTPException(401, "User not found")
    return user

async def require_patient(user: User = Depends(current_user)) -> User:
    if user.role != Role.PATIENT:
        raise HTTPException(403, "Patient access required")
    return user

async def require_lab(user: User = Depends(current_user)) -> User:
    if user.role != Role.LAB:
        raise HTTPException(403, "Lab access required")
    return user

async def require_admin(user: User = Depends(current_user)) -> User:
    if user.role != Role.ADMIN:
        raise HTTPException(403, "Admin access required")
    return user


async def patient_has_platform_access(db: AsyncSession, user: User) -> bool:
    if user.role != Role.PATIENT:
        return True
    now = datetime.utcnow()
    if user.trial_ends_at and now < user.trial_ends_at:
        return True
    r = await db.execute(
        select(Subscription).where(Subscription.user_id == user.id, Subscription.status == SubStatus.ACTIVE)
    )
    return r.scalar_one_or_none() is not None


async def ensure_patient_trial_start(db: AsyncSession, user: User) -> None:
    if user.role != Role.PATIENT:
        return
    if user.trial_ends_at is None:
        user.trial_ends_at = datetime.utcnow() + timedelta(days=3)
        await db.flush()


async def write_audit(
    db: AsyncSession,
    request: Request,
    actor: User,
    action: str,
    target_type: Optional[str],
    target_id: Optional[str],
    before: Optional[dict],
    after: Optional[dict],
) -> None:
    ff = request.headers.get("x-forwarded-for")
    ip = (ff.split(",")[0].strip() if ff else None) or (request.client.host if request.client else None)
    row = AuditLog(
        actor_user_id=actor.id,
        action=action,
        target_type=target_type,
        target_id=target_id,
        ip=(ip or "")[:45] or None,
        user_agent=(request.headers.get("user-agent") or "")[:512] or None,
        before_json=before,
        after_json=after,
    )
    db.add(row)
    await db.flush()


# ═══════════════════════════════════════════
# SCHEMAS (inline — no separate file needed)
# ═══════════════════════════════════════════

class RegisterReq(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    name: str = Field(min_length=2)
    phone: Optional[str] = None
    role: str = "patient"
    city: Optional[str] = None
    lab_name: Optional[str] = None
    license_no: Optional[str] = None
    # Lab location (Google Places)
    place_id: Optional[str] = None
    address: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None

class LoginReq(BaseModel):
    email: EmailStr
    password: str

class SubReq(BaseModel):
    plan: str  # "annual" | "biannual"

class OrderReq(BaseModel):
    draw_type: str = "lab_visit"
    preferred_date: date
    preferred_time: str
    lab_id: Optional[str] = None
    address: Optional[str] = None
    pincode: Optional[str] = None
    city: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    notes: Optional[str] = None

class StatusReq(BaseModel):
    status: str

class NearbyReq(BaseModel):
    lat: float
    lng: float
    radius_km: float = 15

class ProfileReq(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    dob: Optional[date] = None
    gender: Optional[str] = None

class LabProfileReq(BaseModel):
    name: Optional[str] = None
    license_no: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    pincode: Optional[str] = None
    service_pincodes: Optional[list[str]] = None
    home_collection: Optional[bool] = None
    home_fee: Optional[float] = None
    booking_lab_fee_inr: Optional[float] = None
    phone: Optional[str] = None
    email: Optional[str] = None


class AdminCreateLabReq(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    name: str = Field(min_length=2)
    lab_name: str = Field(min_length=2)
    license_no: Optional[str] = None
    city: str = Field(min_length=1)
    address: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    pincode: Optional[str] = None
    phone: Optional[str] = None
    lab_email: Optional[str] = None


class AdminLabBookingFeeReq(BaseModel):
    booking_lab_fee_inr: float = Field(ge=0)


class AdminUserRoleReq(BaseModel):
    role: str  # patient | lab | admin


# ═══════════════════════════════════════════
# SERIALIZERS (lean helper functions)
# ═══════════════════════════════════════════

def ser_user(u: User) -> dict:
    now = datetime.utcnow()
    in_trial = bool(u.trial_ends_at and now < u.trial_ends_at)
    return {
        "id": str(u.id),
        "email": u.email,
        "name": u.name,
        "phone": u.phone,
        "role": u.role.value if hasattr(u.role, "value") else u.role,
        "city": u.city,
        "is_active": u.is_active,
        "created_at": u.created_at.isoformat(),
        "trial_ends_at": u.trial_ends_at.isoformat() if u.trial_ends_at else None,
        "in_trial": in_trial,
    }

def ser_sub(s: Subscription) -> dict:
    return {
        "id": str(s.id),
        "plan": s.plan.value if hasattr(s.plan, "value") else s.plan,
        "status": s.status.value if hasattr(s.status, "value") else s.status,
        "amount": s.amount,
        "starts_at": s.starts_at.isoformat() if s.starts_at else None,
        "expires_at": s.expires_at.isoformat() if s.expires_at else None,
        "draws_total": s.draws_total,
        "draws_used": s.draws_used,
        "razorpay_subscription_id": s.razorpay_subscription_id,
        "razorpay_customer_id": s.razorpay_customer_id,
        "razorpay_payment_id": s.razorpay_payment_id,
        "created_at": s.created_at.isoformat(),
    }

def ser_lab(l) -> dict:
    if isinstance(l, dict): return l  # Already serialized (from nearby search)
    return {
        "id": str(l.id),
        "name": l.name,
        "license_no": l.license_no,
        "address": l.address,
        "city": l.city,
        "pincode": l.pincode,
        "lat": l.lat,
        "lng": l.lng,
        "service_pincodes": l.service_pincodes,
        "phone": l.phone,
        "email": l.email,
        "home_collection": l.home_collection,
        "home_fee": l.home_fee,
        "booking_lab_fee_inr": getattr(l, "booking_lab_fee_inr", 0.0) or 0.0,
        "is_verified": l.is_verified,
        "rating": l.rating,
        "total_orders": l.total_orders,
    }

def ser_order(o: Order) -> dict:
    return {
        "id": str(o.id), "order_no": o.order_no, "status": o.status.value if hasattr(o.status, 'value') else o.status,
        "draw_type": o.draw_type.value if hasattr(o.draw_type, 'value') else o.draw_type,
        "preferred_date": o.preferred_date.isoformat() if o.preferred_date else None,
        "preferred_time": o.preferred_time, "address": o.address, "city": o.city, "notes": o.notes,
        "home_fee": o.home_fee,
        "platform_fee_inr": getattr(o, "platform_fee_inr", 0.0) or 0.0,
        "lab_fee_inr": getattr(o, "lab_fee_inr", 0.0) or 0.0,
        "currency": getattr(o, "currency", "INR") or "INR",
        "payment_status": getattr(o, "payment_status", "pending") or "pending",
        "razorpay_order_id": getattr(o, "razorpay_order_id", None),
        "created_at": o.created_at.isoformat(),
        "patient": ser_user(o.patient) if o.patient else None,
        "lab": ser_lab(o.lab) if o.lab else None,
    }

def ser_biomarker(b: Biomarker) -> dict:
    return {"id": str(b.id), "name": b.name, "category": b.category, "value": b.value, "unit": b.unit, "ref_min": b.ref_min, "ref_max": b.ref_max, "optimal_min": b.optimal_min, "optimal_max": b.optimal_max, "status": b.status.value if hasattr(b.status, 'value') else b.status, "ai_note": b.ai_note}

def ser_insight(i: Insight) -> dict:
    return {"id": str(i.id), "title": i.title, "severity": i.severity.value if hasattr(i.severity, 'value') else i.severity, "icon": i.icon, "summary": i.summary, "actions": i.actions or [], "related_biomarkers": i.related_biomarkers or [], "category": i.category, "confidence": i.confidence}

def ser_report(r: Report) -> dict:
    return {
        "id": str(r.id), "order_id": str(r.order_id), "ai_status": r.ai_status,
        "prana_score": r.prana_score, "bio_age": r.bio_age, "grade": r.grade,
        "health_plan": r.health_plan, "created_at": r.created_at.isoformat(),
        "biomarkers": [ser_biomarker(b) for b in (r.biomarkers or [])],
        "insights": [ser_insight(i) for i in (r.insights or [])],
    }

def parse_plan(value: str) -> Plan:
    try:
        return Plan(value)
    except ValueError:
        raise HTTPException(400, "Invalid plan")

def parse_draw_type(value: str) -> DrawType:
    try:
        return DrawType(value)
    except ValueError:
        raise HTTPException(400, "Invalid draw_type")

def parse_order_status(value: str) -> OrderStatus:
    try:
        return OrderStatus(value)
    except ValueError:
        raise HTTPException(400, "Invalid status")

async def ensure_order_access(order: Order, user: User, db: AsyncSession) -> None:
    if user.role == Role.PATIENT and order.patient_id == user.id:
        return
    if user.role == Role.LAB and order.lab_id:
        r = await db.execute(select(Lab).where(Lab.id == order.lab_id, Lab.user_id == user.id))
        if r.scalar_one_or_none():
            return
    raise HTTPException(403, "Access denied")


async def ensure_report_access(report: Report, user: User, db: AsyncSession) -> None:
    if user.role == Role.PATIENT:
        if report.patient_id != user.id:
            raise HTTPException(403, "Access denied")
        if not await patient_has_platform_access(db, user):
            raise HTTPException(403, "Active subscription or trial required to view reports")
        return
    if user.role == Role.LAB:
        order = await db.get(Order, report.order_id)
        if order and order.lab_id:
            r = await db.execute(select(Lab).where(Lab.id == order.lab_id, Lab.user_id == user.id))
            if r.scalar_one_or_none():
                return
    raise HTTPException(403, "Access denied")


# ═══════════════════════════════════════════
# ROUTES — AUTH
# ═══════════════════════════════════════════

@app.post("/api/v1/auth/register", status_code=201)
async def register(req: RegisterReq, response: Response, request: Request, db: AsyncSession = Depends(get_db)):
    try:
        role_enum = Role(req.role)
    except ValueError:
        raise HTTPException(400, "Invalid role")
    if role_enum != Role.PATIENT:
        raise HTTPException(403, "Only patient self-registration is allowed")

    # Normalize optional inputs so DB uniqueness constraints don't treat "" as a real value.
    phone = req.phone.strip() if req.phone else None
    if phone == "":
        phone = None
    city = req.city.strip() if req.city else None
    if city == "":
        city = None
    lab_name = req.lab_name.strip() if req.lab_name else None
    if lab_name == "":
        lab_name = None
    license_no = req.license_no.strip() if req.license_no else None
    if license_no == "":
        license_no = None
    address = req.address.strip() if req.address else None
    if address == "":
        address = None

    lat = req.lat if req.lat is not None else None
    lng = req.lng if req.lng is not None else None

    if await get_user_by_email(db, req.email):
        raise HTTPException(400, "Email already registered")
    if phone:
        if await get_user_by_phone(db, phone):
            raise HTTPException(400, "Phone already registered")

    user = User(
        email=req.email,
        password_hash=hash_pw(req.password),
        name=req.name,
        phone=phone,
        role=role_enum,
        city=city,
    )

    try:
        db.add(user)
        await db.flush()
        await ensure_patient_trial_start(db, user)

    except IntegrityError as e:
        # Fallback for any uniqueness constraint violations we missed pre-check.
        msg = "Registration failed"
        err = str(e)
        if "users_phone_key" in err:
            msg = "Phone already registered"
        elif "users_email_key" in err:
            msg = "Email already registered"
        raise HTTPException(400, msg)

    raw = await create_refresh_session(db, user.id, request)
    attach_refresh_cookie(response, raw)
    return {"access_token": create_token(user.id, user.role), "user": ser_user(user)}

@app.post("/api/v1/auth/login")
async def login(req: LoginReq, response: Response, request: Request, db: AsyncSession = Depends(get_db)):
    user = await authenticate(db, req.email, req.password)
    if not user:
        raise HTTPException(401, "Invalid credentials")
    await ensure_patient_trial_start(db, user)
    raw = await create_refresh_session(db, user.id, request)
    attach_refresh_cookie(response, raw)
    return {"access_token": create_token(user.id, user.role), "user": ser_user(user)}


@app.post("/api/v1/auth/refresh")
async def refresh(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    assert_refresh_ip_rate(request, s.REFRESH_RATE_LIMIT_IP_PER_HOUR)
    raw_cookie = request.cookies.get(REFRESH_COOKIE_NAME)
    resolved = await resolve_refresh_session(db, raw_cookie)
    if not resolved:
        clear_refresh_cookie(response)
        raise HTTPException(401, "Invalid or expired session")
    sess, user = resolved
    if await refresh_count_last_hour(db, user.id) > s.REFRESH_RATE_LIMIT_USER_PER_HOUR:
        raise HTTPException(429, "Too many refresh requests for this account")
    await revoke_session(db, sess)
    new_raw = await create_refresh_session(db, user.id, request)
    attach_refresh_cookie(response, new_raw)
    return {"access_token": create_token(user.id, user.role), "user": ser_user(user)}


@app.post("/api/v1/auth/logout")
async def logout(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    raw_cookie = request.cookies.get(REFRESH_COOKIE_NAME)
    resolved = await resolve_refresh_session(db, raw_cookie)
    if resolved:
        await revoke_session(db, resolved[0])
    clear_refresh_cookie(response)
    return {"message": "ok"}

@app.get("/api/v1/auth/me")
async def me(user: User = Depends(current_user)):
    return ser_user(user)

@app.patch("/api/v1/auth/me")
async def update_me(req: ProfileReq, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    for k, v in req.model_dump(exclude_unset=True).items():
        setattr(user, k, v)
    await db.flush()
    return ser_user(user)


# ═══════════════════════════════════════════
# ROUTES — SUBSCRIPTIONS
# ═══════════════════════════════════════════

@app.post("/api/v1/subscriptions", status_code=201)
async def create_sub(req: SubReq, user: User = Depends(require_patient), db: AsyncSession = Depends(get_db)):
    # Check existing
    r = await db.execute(select(Subscription).where(Subscription.user_id == user.id, Subscription.status == SubStatus.ACTIVE))
    if r.scalar_one_or_none():
        raise HTTPException(400, "Active subscription exists")
    plan = parse_plan(req.plan)
    info = PLAN_PRICING.get(plan)
    now = datetime.utcnow()
    sub = Subscription(user_id=user.id, plan=plan, status=SubStatus.ACTIVE, amount=info["amount"], starts_at=now, expires_at=now + timedelta(days=365), draws_total=info["draws"])
    db.add(sub)
    await db.flush()
    return ser_sub(sub)


class RazorpaySubReq(BaseModel):
    plan: str  # "annual" | "biannual"


@app.post("/api/v1/subscriptions/razorpay", status_code=201)
async def create_razorpay_sub(req: RazorpaySubReq, user: User = Depends(require_patient), db: AsyncSession = Depends(get_db)):
    """
    Create a Razorpay subscription and a matching internal Subscription row in PENDING state.

    Frontend will use the Razorpay subscription_id in Razorpay Standard Checkout for mandate authorization.
    Activation is done asynchronously via the webhook endpoint.
    """
    if not s.RAZORPAY_KEY_ID or not s.RAZORPAY_KEY_SECRET:
        raise HTTPException(500, "Razorpay is not configured (missing API keys).")

    # Prevent duplicate subscriptions while one is still pending.
    r = await db.execute(
        select(Subscription).where(Subscription.user_id == user.id).where(
            Subscription.status.in_([SubStatus.ACTIVE, SubStatus.PENDING])
        )
    )
    if r.scalar_one_or_none():
        raise HTTPException(400, "Active or pending subscription exists")

    plan = parse_plan(req.plan)
    info = PLAN_PRICING.get(plan)
    if not info:
        raise HTTPException(400, "Invalid plan")

    now = datetime.utcnow()

    # Create internal row first so we have something to update on webhook.
    sub = Subscription(
        user_id=user.id,
        plan=plan,
        status=SubStatus.PENDING,
        amount=info["amount"],
        starts_at=now,
        expires_at=now + timedelta(days=365),
        draws_total=info["draws"],
        draws_used=0,
    )
    db.add(sub)
    await db.flush()

    plan_rzp_id = s.RAZORPAY_PLAN_ANNUAL_ID if plan == Plan.ANNUAL else s.RAZORPAY_PLAN_BIANNUAL_ID
    if not plan_rzp_id:
        raise HTTPException(500, "Razorpay plan id is not configured for this plan.")

    # Razorpay: create subscription (plan_id + total_count are required).
    # We keep total_count=1 because our internal subscription is yearly; draws are tracked via draws_total/draws_used.
    rzp_sub = create_razorpay_subscription(plan_rzp_id=plan_rzp_id, total_count=1)
    rzp_sub_id = str(rzp_sub.get("id"))
    if not rzp_sub_id:
        raise HTTPException(500, "Failed to create Razorpay subscription")

    sub.razorpay_subscription_id = rzp_sub_id

    # Best-effort: store customer id if Razorpay returns it.
    cust_id = rzp_sub.get("customer_id") or rzp_sub.get("customerId")
    if cust_id:
        sub.razorpay_customer_id = str(cust_id)

    # Best-effort: update billing period timestamps if present.
    start_at = rzp_sub.get("start_at")
    end_at = rzp_sub.get("end_at") or rzp_sub.get("expire_by")
    try:
        if isinstance(start_at, int):
            sub.starts_at = datetime.fromtimestamp(start_at)
        if isinstance(end_at, int):
            sub.expires_at = datetime.fromtimestamp(end_at)
    except Exception:
        pass

    await db.flush()

    return {
        "internal_subscription_id": str(sub.id),
        "razorpay_key_id": s.RAZORPAY_KEY_ID,
        "razorpay_subscription_id": rzp_sub_id,
        "status": sub.status.value,
        "amount": sub.amount,
        "draws_total": sub.draws_total,
        "prefill": {
            "name": user.name,
            "email": user.email,
            "contact": user.phone,
        },
    }


@app.post("/api/v1/payments/razorpay/webhook")
async def razorpay_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """
    Razorpay webhook endpoint.

    Razorpay sends events for subscription changes. We verify signature and then update our internal subscription status.
    """
    if not s.RAZORPAY_WEBHOOK_SECRET:
        # Webhook secret is required to verify authenticity.
        raise HTTPException(500, "Razorpay webhook secret is not configured.")

    body = await request.body()
    signature = request.headers.get("X-Razorpay-Signature")
    if not verify_webhook_signature(body=body, signature_header=signature, secret=s.RAZORPAY_WEBHOOK_SECRET):
        raise HTTPException(400, "Invalid Razorpay webhook signature")

    try:
        event = json.loads(body.decode("utf-8"))
    except Exception:
        raise HTTPException(400, "Invalid webhook payload")

    await apply_subscription_webhook_event(db=db, event=event)
    await apply_order_payment_webhook_event(db=db, event=event)
    return {"status": "ok"}

@app.get("/api/v1/subscriptions/active")
async def get_active_sub(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    r = await db.execute(select(Subscription).where(Subscription.user_id == user.id, Subscription.status == SubStatus.ACTIVE).order_by(Subscription.created_at.desc()))
    sub = r.scalar_one_or_none()
    if not sub:
        raise HTTPException(404, "No active subscription")
    return ser_sub(sub)

@app.get("/api/v1/subscriptions/latest")
async def get_latest_sub(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """
    Returns the latest subscription for the current user, regardless of status.
    Useful for the frontend payment flow to stop polling on FAILED/CANCELLED.
    """
    r = await db.execute(
        select(Subscription)
        .where(Subscription.user_id == user.id)
        .order_by(Subscription.created_at.desc())
        .limit(1)
    )
    sub = r.scalar_one_or_none()
    if not sub:
        raise HTTPException(404, "No subscription found")
    return ser_sub(sub)

@app.post("/api/v1/subscriptions/{sub_id}/cancel")
async def cancel_sub(sub_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    r = await db.execute(select(Subscription).where(Subscription.id == UUID(sub_id), Subscription.user_id == user.id))
    sub = r.scalar_one_or_none()
    if not sub:
        raise HTTPException(404, "Subscription not found")
    sub.status = SubStatus.CANCELLED
    return {"message": "Cancelled"}


# ═══════════════════════════════════════════
# ROUTES — ORDERS
# ═══════════════════════════════════════════

@app.post("/api/v1/orders", status_code=201)
async def create_order(req: OrderReq, user: User = Depends(require_patient), db: AsyncSession = Depends(get_db)):
    draw_type = parse_draw_type(req.draw_type)
    try:
        lab_id = UUID(req.lab_id) if req.lab_id else None
    except ValueError:
        raise HTTPException(400, "Invalid lab_id")

    if not lab_id and req.lat is not None and req.lng is not None:
        lab_pick = await auto_assign_lab(db, req.lat, req.lng, draw_type.value)
        if lab_pick:
            lab_id = UUID(lab_pick["id"])

    if not lab_id:
        raise HTTPException(400, "Select a partner lab or enable location to auto-assign")

    lab_row = await db.get(Lab, lab_id)
    if not lab_row:
        raise HTTPException(400, "Lab not found")

    home_fee = 199.0 if draw_type == DrawType.HOME else 0.0
    platform_fee = float(s.BOOKING_PLATFORM_FEE_INR)
    lab_fee = float(lab_row.booking_lab_fee_inr or 0.0)
    total_inr = platform_fee + lab_fee + home_fee

    sub_row = None
    r = await db.execute(
        select(Subscription).where(Subscription.user_id == user.id, Subscription.status == SubStatus.ACTIVE)
    )
    sub_row = r.scalar_one_or_none()

    order = Order(
        order_no=f"PH-{uuid.uuid4().int % 100000:05d}",
        patient_id=user.id,
        lab_id=lab_id,
        sub_id=sub_row.id if sub_row else None,
        draw_type=draw_type,
        preferred_date=req.preferred_date,
        preferred_time=req.preferred_time,
        address=req.address,
        pincode=req.pincode,
        city=req.city or user.city,
        lat=req.lat,
        lng=req.lng,
        notes=req.notes,
        home_fee=home_fee,
        platform_fee_inr=platform_fee,
        lab_fee_inr=lab_fee,
        currency="INR",
        payment_status="pending",
    )
    db.add(order)
    await db.flush()

    checkout = None
    if s.RAZORPAY_KEY_ID and s.RAZORPAY_KEY_SECRET:
        amount_paise = int(round(total_inr * 100))
        try:
            rz = create_razorpay_booking_order(
                amount_paise=amount_paise,
                receipt=order.order_no,
                notes={
                    "internal_order_id": str(order.id),
                    "platform_fee_inr": str(platform_fee),
                    "lab_fee_inr": str(lab_fee),
                    "home_fee_inr": str(home_fee),
                },
            )
            order.razorpay_order_id = str(rz.get("id"))
            await db.flush()
            checkout = {
                "razorpay_key_id": s.RAZORPAY_KEY_ID,
                "order_id": order.razorpay_order_id,
                "amount": amount_paise,
                "currency": "INR",
                "prefill": {"name": user.name, "email": user.email, "contact": user.phone},
            }
        except Exception as e:
            log.exception("Razorpay order create failed: %s", e)
            raise HTTPException(502, "Payment provider error") from e
    else:
        # Dev / demo: no keys — treat booking as paid so labs can fulfil without webhook.
        order.payment_status = "paid"

    await db.flush()
    out = ser_order(order)
    if checkout:
        out["checkout"] = checkout
    return out

@app.get("/api/v1/orders")
async def list_orders(status: Optional[str] = None, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    if user.role == Role.ADMIN:
        raise HTTPException(403, "Use GET /api/v1/admin/orders")
    q = select(Order)
    if user.role == Role.PATIENT:
        q = q.where(Order.patient_id == user.id)
    elif user.role == Role.LAB:
        lab_r = await db.execute(select(Lab).where(Lab.user_id == user.id))
        lab = lab_r.scalar_one_or_none()
        if not lab:
            return []
        q = q.where(Order.lab_id == lab.id)
    if status:
        q = q.where(Order.status == status)
    q = q.order_by(Order.created_at.desc()).limit(50)
    result = await db.execute(q)
    return [ser_order(o) for o in result.scalars().all()]

@app.get("/api/v1/orders/{order_id}")
async def get_order(order_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    try:
        order_uuid = UUID(order_id)
    except ValueError:
        raise HTTPException(400, "Invalid order_id")
    order = await db.get(Order, order_uuid)
    if not order:
        raise HTTPException(404, "Order not found")
    await ensure_order_access(order, user, db)
    return ser_order(order)

@app.patch("/api/v1/orders/{order_id}/status")
async def update_order_status(order_id: str, req: StatusReq, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    try:
        order_uuid = UUID(order_id)
    except ValueError:
        raise HTTPException(400, "Invalid order_id")
    order = await db.get(Order, order_uuid)
    if not order:
        raise HTTPException(404, "Order not found")
    await ensure_order_access(order, user, db)
    status = parse_order_status(req.status)
    order.status = status
    if status == OrderStatus.SAMPLE_COLLECTED:
        order.collected_at = datetime.utcnow()
    elif status == OrderStatus.SCHEDULED:
        pass  # Could set scheduled_date
    await db.flush()
    return ser_order(order)


# ═══════════════════════════════════════════
# ROUTES — LABS
# ═══════════════════════════════════════════

@app.post("/api/v1/labs/nearby")
async def nearby_labs(req: NearbyReq, db: AsyncSession = Depends(get_db)):
    return await find_nearby_labs(db, req.lat, req.lng, req.radius_km)

@app.get("/api/v1/labs/me")
async def my_lab(user: User = Depends(require_lab), db: AsyncSession = Depends(get_db)):
    r = await db.execute(select(Lab).where(Lab.user_id == user.id))
    lab = r.scalar_one_or_none()
    if not lab:
        raise HTTPException(404, "Lab not found")
    return ser_lab(lab)

@app.patch("/api/v1/labs/me")
async def update_lab(req: LabProfileReq, user: User = Depends(require_lab), db: AsyncSession = Depends(get_db)):
    r = await db.execute(select(Lab).where(Lab.user_id == user.id))
    lab = r.scalar_one_or_none()
    if not lab:
        raise HTTPException(404, "Lab not found")
    for k, v in req.model_dump(exclude_unset=True).items():
        setattr(lab, k, v)
    await db.flush()
    return ser_lab(lab)

@app.get("/api/v1/labs/stats")
async def lab_stats(user: User = Depends(require_lab), db: AsyncSession = Depends(get_db)):
    r = await db.execute(select(Lab).where(Lab.user_id == user.id))
    lab = r.scalar_one_or_none()
    if not lab:
        raise HTTPException(404, "Lab not found")
    stats = await db.execute(
        select(
            func.count(Order.id).label("total"),
            func.count(case((Order.status == OrderStatus.PENDING, 1))).label("pending"),
            func.count(case((Order.status == OrderStatus.SCHEDULED, 1))).label("scheduled"),
            func.count(case((Order.status == OrderStatus.SAMPLE_COLLECTED, 1))).label("collected"),
            func.count(case((Order.status == OrderStatus.COMPLETED, 1))).label("completed"),
            func.coalesce(func.sum(Order.home_fee), 0).label("revenue"),
        ).where(Order.lab_id == lab.id)
    )
    row = stats.one()
    return {"total_orders": row.total, "pending": row.pending, "scheduled": row.scheduled, "collected": row.collected, "completed": row.completed, "revenue": float(row.revenue) + row.total * 1200, "rating": lab.rating}


# ═══════════════════════════════════════════
# ROUTES — ADMIN
# ═══════════════════════════════════════════

@app.post("/api/v1/admin/labs", status_code=201)
async def admin_create_lab(
    req: AdminCreateLabReq,
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    if await get_user_by_email(db, req.email):
        raise HTTPException(400, "Email already registered")
    phone = req.phone.strip() if req.phone else None
    lu = User(
        email=req.email,
        password_hash=hash_pw(req.password),
        name=req.name,
        phone=phone,
        role=Role.LAB,
        city=req.city,
    )
    db.add(lu)
    await db.flush()
    lab = Lab(
        user_id=lu.id,
        name=req.lab_name,
        license_no=req.license_no,
        city=req.city,
        address=req.address,
        lat=req.lat,
        lng=req.lng,
        pincode=req.pincode,
        phone=req.phone,
        email=req.lab_email,
        is_verified=s.LAB_AUTO_VERIFY or s.DEBUG,
    )
    db.add(lab)
    await db.flush()
    await write_audit(
        db,
        request,
        admin,
        "admin.lab_created",
        "lab",
        str(lab.id),
        None,
        {"user_id": str(lu.id), "email": lu.email, "lab_name": lab.name},
    )
    return {"user": ser_user(lu), "lab": ser_lab(lab)}


@app.patch("/api/v1/admin/labs/{lab_id}/booking-fee")
async def admin_patch_lab_booking_fee(
    lab_id: str,
    req: AdminLabBookingFeeReq,
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    try:
        lid = UUID(lab_id)
    except ValueError:
        raise HTTPException(400, "Invalid lab_id")
    lab = await db.get(Lab, lid)
    if not lab:
        raise HTTPException(404, "Lab not found")
    before = {"booking_lab_fee_inr": lab.booking_lab_fee_inr}
    lab.booking_lab_fee_inr = req.booking_lab_fee_inr
    await db.flush()
    await write_audit(
        db,
        request,
        admin,
        "admin.lab_booking_fee",
        "lab",
        str(lab.id),
        before,
        {"booking_lab_fee_inr": lab.booking_lab_fee_inr},
    )
    return ser_lab(lab)


@app.patch("/api/v1/admin/users/{user_id}/role")
async def admin_patch_user_role(
    user_id: str,
    req: AdminUserRoleReq,
    request: Request,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    try:
        uid = UUID(user_id)
    except ValueError:
        raise HTTPException(400, "Invalid user_id")
    target = await db.get(User, uid)
    if not target:
        raise HTTPException(404, "User not found")
    try:
        new_role = Role(req.role)
    except ValueError:
        raise HTTPException(400, "Invalid role")
    before = {"role": target.role.value if hasattr(target.role, "value") else str(target.role)}
    target.role = new_role
    await db.flush()
    await write_audit(
        db,
        request,
        admin,
        "admin.user_role_changed",
        "user",
        str(target.id),
        before,
        {"role": target.role.value},
    )
    return ser_user(target)


@app.get("/api/v1/admin/orders")
async def admin_list_orders(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    q = select(Order).order_by(Order.created_at.desc()).limit(100)
    result = await db.execute(q)
    return [ser_order(o) for o in result.scalars().all()]


@app.get("/api/v1/admin/reports")
async def admin_list_reports(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    r = await db.execute(select(Report).order_by(Report.created_at.desc()).limit(50))
    return [ser_report(x) for x in r.scalars().all()]


@app.get("/api/v1/admin/reports/{report_id}")
async def admin_get_report(report_id: str, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    try:
        rid = UUID(report_id)
    except ValueError:
        raise HTTPException(400, "Invalid report_id")
    report = await db.get(Report, rid)
    if not report:
        raise HTTPException(404, "Report not found")
    return ser_report(report)


@app.get("/api/v1/admin/audit")
async def admin_list_audit(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    r = await db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(100))
    rows = r.scalars().all()
    return [
        {
            "id": str(x.id),
            "actor_user_id": str(x.actor_user_id),
            "action": x.action,
            "target_type": x.target_type,
            "target_id": x.target_id,
            "ip": x.ip,
            "before_json": x.before_json,
            "after_json": x.after_json,
            "created_at": x.created_at.isoformat() if x.created_at else None,
        }
        for x in rows
    ]


# ═══════════════════════════════════════════
# ROUTES — REPORTS (with BackgroundTasks)
# ═══════════════════════════════════════════

async def _run_ai_analysis(order_id: str, pdf_bytes: bytes, filename: str):
    """Background task — runs AI pipeline without blocking the request."""
    async with async_session() as db:
        try:
            order = await db.get(Order, UUID(order_id))
            if order:
                await process_report(db, order, pdf_bytes, filename)
                await db.commit()
                log.info(f"✓ AI analysis complete for {order.order_no}")
        except Exception as e:
            log.error(f"✗ Background AI failed: {e}")
            await db.rollback()


@app.post("/api/v1/reports/upload/{order_id}", status_code=202)
async def upload_report(order_id: str, bg: BackgroundTasks, file: UploadFile = File(...), user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "PDF only")
    contents = await file.read()
    if len(contents) > s.MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(400, f"Max {s.MAX_UPLOAD_MB}MB")
    if len(contents) < 5 or contents[:5] != b"%PDF-":
        raise HTTPException(400, "Invalid PDF file")

    try:
        order_uuid = UUID(order_id)
    except ValueError:
        raise HTTPException(400, "Invalid order_id")
    order = await db.get(Order, order_uuid)
    if not order:
        raise HTTPException(404, "Order not found")
    await ensure_order_access(order, user, db)
    if user.role == Role.LAB and getattr(order, "payment_status", "pending") != "paid":
        raise HTTPException(402, "Booking payment required before upload")

    prev_status = order.status
    order.status = OrderStatus.PROCESSING
    await db.flush()

    try:
        scan_pdf_bytes(contents)
    except VirusScanError as e:
        order.status = prev_status
        await db.flush()
        raise HTTPException(400, str(e)) from e

    bg.add_task(_run_ai_analysis, order_id, contents, file.filename)
    return {"message": "Upload received. AI analysis started.", "order_id": order_id, "status": "processing"}

@app.get("/api/v1/reports/latest")
async def latest_report(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    if user.role != Role.PATIENT:
        raise HTTPException(403, "Patient only")
    if not await patient_has_platform_access(db, user):
        raise HTTPException(403, "Active subscription or trial required to view reports")
    r = await db.execute(select(Report).where(Report.patient_id == user.id).order_by(Report.created_at.desc()).limit(1))
    report = r.scalar_one_or_none()
    if not report:
        raise HTTPException(404, "No reports")
    return ser_report(report)

@app.get("/api/v1/reports")
async def list_reports(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """
    List reports for:
    - Patient: reports where `reports.patient_id == user.id`
    - Lab: reports linked to orders whose `orders.lab_id` matches lab owned by this lab user
    """
    if user.role == Role.PATIENT:
        if not await patient_has_platform_access(db, user):
            raise HTTPException(403, "Active subscription or trial required to view reports")
        r = await db.execute(
            select(Report)
            .where(Report.patient_id == user.id)
            .order_by(Report.created_at.desc())
            .limit(20)
        )
        reports = r.scalars().all()
        return [ser_report(x) for x in reports]

    if user.role == Role.LAB:
        lab_r = await db.execute(select(Lab).where(Lab.user_id == user.id))
        lab = lab_r.scalar_one_or_none()
        if not lab:
            return []

        r = await db.execute(
            select(Report)
            .join(Order, Order.id == Report.order_id)
            .where(Order.lab_id == lab.id)
            .order_by(Report.created_at.desc())
            .limit(20)
        )
        reports = r.scalars().all()
        return [ser_report(x) for x in reports]

    raise HTTPException(403, "Use GET /api/v1/admin/reports")

@app.get("/api/v1/reports/{report_id}")
async def get_report(report_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    try:
        report_uuid = UUID(report_id)
    except ValueError:
        raise HTTPException(400, "Invalid report_id")
    report = await db.get(Report, report_uuid)
    if not report:
        raise HTTPException(404, "Report not found")
    await ensure_report_access(report, user, db)
    return ser_report(report)

@app.get("/api/v1/reports/{report_id}/summary")
async def report_summary(report_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    try:
        report_uuid = UUID(report_id)
    except ValueError:
        raise HTTPException(400, "Invalid report_id")
    report = await db.get(Report, report_uuid)
    if not report:
        raise HTTPException(404, "Report not found")
    await ensure_report_access(report, user, db)
    stats = await db.execute(
        select(
            func.count(Biomarker.id).label("total"),
            func.count(case((Biomarker.status == BmStatus.OPTIMAL, 1))).label("optimal"),
            func.count(case((Biomarker.status.in_([BmStatus.BORDERLINE, BmStatus.ELEVATED]), 1))).label("borderline"),
            func.count(case((Biomarker.status.in_([BmStatus.LOW, BmStatus.HIGH, BmStatus.CRITICAL]), 1))).label("attention"),
        ).where(Biomarker.report_id == report_uuid)
    )
    row = stats.one()
    return {"total": row.total, "optimal": row.optimal, "borderline": row.borderline, "attention": row.attention, "prana_score": report.prana_score, "bio_age": report.bio_age, "grade": report.grade}


# ═══════════════════════════════════════════
# HEALTH + CONFIG
# ═══════════════════════════════════════════

@app.get("/api/health")
async def health():
    return {"status": "healthy", "ai": "on" if s.GCP_PROJECT_ID else "mock"}

@app.get("/api/v1/config")
async def public_config():
    return {
        "plans": {"annual": {"amount": 1999, "draws": 1}, "biannual": {"amount": 3499, "draws": 2}},
        "cities": ["Mumbai", "Delhi NCR", "Bangalore", "Hyderabad", "Chennai", "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Lucknow"],
        "razorpay_key": s.RAZORPAY_KEY_ID or None,
        "booking_platform_fee_inr": s.BOOKING_PLATFORM_FEE_INR,
        "max_upload_mb": s.MAX_UPLOAD_MB,
        "refresh_rate_limit_ip_per_hour": s.REFRESH_RATE_LIMIT_IP_PER_HOUR,
        "refresh_rate_limit_user_per_hour": s.REFRESH_RATE_LIMIT_USER_PER_HOUR,
    }
