"""Prāna Health — Services (auth + AI + lab matching)"""
import os, json, math, logging, uuid
from datetime import datetime, timedelta
from typing import Optional
from uuid import UUID

import jwt
from passlib.context import CryptContext
from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from config import get_settings
from db import User, Lab, Report, Biomarker, Insight, Order, OrderStatus, BmStatus, Severity

s = get_settings()
log = logging.getLogger("prana")
pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
os.makedirs(s.UPLOAD_DIR, exist_ok=True)


# ═══════════════════════════════════════════
# AUTH
# ═══════════════════════════════════════════

def hash_pw(password: str) -> str:
    return pwd.hash(password)

def verify_pw(plain: str, hashed: str) -> bool:
    return pwd.verify(plain, hashed)

def create_token(user_id: UUID, role: str, token_type: str = "access") -> str:
    if token_type != "access":
        raise ValueError("Only access JWT is issued; refresh uses HttpOnly cookie sessions.")
    exp = datetime.utcnow() + timedelta(minutes=s.ACCESS_TOKEN_EXPIRE_MINUTES)
    role_val = role.value if hasattr(role, "value") else role
    return jwt.encode(
        {"sub": str(user_id), "role": role_val, "type": "access", "exp": exp},
        s.SECRET_KEY,
        algorithm=s.JWT_ALGO,
    )

def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, s.SECRET_KEY, algorithms=[s.JWT_ALGO])
    except jwt.ExpiredSignatureError:
        raise ValueError("Token expired")
    except jwt.InvalidTokenError:
        raise ValueError("Invalid token")

async def get_user_by_email(db: AsyncSession, email: str) -> Optional[User]:
    r = await db.execute(select(User).where(User.email == email))
    return r.scalar_one_or_none()

async def get_user_by_phone(db: AsyncSession, phone: str) -> Optional[User]:
    r = await db.execute(select(User).where(User.phone == phone))
    return r.scalar_one_or_none()

async def authenticate(db: AsyncSession, email: str, password: str) -> Optional[User]:
    user = await get_user_by_email(db, email)
    if user and verify_pw(password, user.password_hash):
        return user
    return None


# ═══════════════════════════════════════════
# LAB MATCHING (Haversine)
# ═══════════════════════════════════════════

def haversine(lat1, lon1, lat2, lon2) -> float:
    R = 6371
    dlat, dlon = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dlat/2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))

async def find_nearby_labs(db: AsyncSession, lat: float, lng: float, radius_km: float = 15, home_only: bool = False) -> list[dict]:
    q = select(Lab).where(Lab.is_verified == True, Lab.lat.isnot(None))
    if home_only:
        q = q.where(Lab.home_collection == True)
    result = await db.execute(q)

    nearby = []
    for lab in result.scalars().all():
        d = haversine(lat, lng, lab.lat, lab.lng)
        if d <= radius_km:
            nearby.append({
                "id": str(lab.id), "name": lab.name, "license_no": lab.license_no,
                "address": lab.address, "city": lab.city, "pincode": lab.pincode,
                "lat": lab.lat, "lng": lab.lng,
                "home_collection": lab.home_collection, "home_fee": lab.home_fee,
                "booking_lab_fee_inr": float(getattr(lab, "booking_lab_fee_inr", 0.0) or 0.0),
                "rating": lab.rating, "total_orders": lab.total_orders,
                "distance_km": round(d, 2),
            })
    nearby.sort(key=lambda x: x["distance_km"])
    return nearby[:20]

async def auto_assign_lab(db: AsyncSession, lat: float, lng: float, draw_type: str) -> Optional[dict]:
    labs = await find_nearby_labs(db, lat, lng, radius_km=25, home_only=(draw_type == "home_collection"))
    if labs:
        return max(labs[:3], key=lambda x: x["rating"])  # Best rated among top 3 closest
    return None


# ═══════════════════════════════════════════
# GEMINI AI SERVICE
# ═══════════════════════════════════════════

EXTRACT_PROMPT = """You are a clinical lab report parser for an Indian health platform.
Extract ALL biomarker values from this blood test report. Return ONLY valid JSON:
{
  "patient_name": "...", "patient_age": ..., "patient_gender": "...",
  "biomarkers": [
    {"name": "...", "value": ..., "unit": "...", "ref_min": ..., "ref_max": ..., "category": "<Heart|Liver|Kidney|Metabolic|Thyroid|Hormones|Inflammation|Nutrients|Immune|Blood>"},
    ...
  ]
}
Extract every single biomarker. Be precise with values and units."""

ANALYZE_PROMPT = """You are Prāna Health's AI physician — expert in preventive medicine and South Asian health.

PATIENT: {name}, {age}yo {gender}, {city}
BIOMARKERS:
{biomarker_json}

Return ONLY valid JSON:
{{
  "prana_score": <0-100>,
  "bio_age": <estimated biological age>,
  "grade": "<A+|A|B+|B|C|D|F>",
  "assessments": [
    {{"name": "<biomarker>", "status": "<optimal|borderline|elevated|low|high|critical>", "optimal_min": ..., "optimal_max": ..., "ai_note": "<brief note>"}}
  ],
  "insights": [
    {{
      "title": "...", "severity": "<low|medium|high|critical>", "icon": "<emoji>",
      "summary": "<2-3 sentences with specific values, South Asian context>",
      "actions": ["<India-specific recommendation with foods/brands/habits>", ...],
      "related_biomarkers": ["..."], "category": "...", "confidence": <0-1>
    }}
  ],
  "health_plan": {{
    "diet": ["<Indian food recommendations>", ...],
    "supplements": ["<with dosage and Indian brands>", ...],
    "lifestyle": ["<specific changes>", ...],
    "followup": ["<tests to rerun and when>", ...]
  }}
}}

RULES: Reference specific values. Consider South Asian genetics (diabetes, heart, Vit D).
Recommend Indian foods (millets, dal, turmeric, ghee, amla). Suggest Indian brands.
Look for cross-biomarker patterns. Sort insights by severity."""


async def gemini_extract_pdf(pdf_bytes: bytes) -> dict:
    """Pass 1: PDF → biomarker extraction via Gemini vision."""
    if not s.GCP_PROJECT_ID:
        return _mock_extraction()

    import google.generativeai as genai
    from google.api_core.exceptions import ResourceExhausted

    for region in s.fallback_regions:
        try:
            model = genai.GenerativeModel(s.GEMINI_MODEL)
            resp = model.generate_content(
                [EXTRACT_PROMPT, {"mime_type": "application/pdf", "data": pdf_bytes}],
                generation_config=genai.GenerationConfig(temperature=0.1, max_output_tokens=8192, response_mime_type="application/json"),
            )
            result = json.loads(resp.text)
            result["_region"] = region
            return result
        except ResourceExhausted:
            log.warning(f"Rate limited in {region}, trying next...")
        except Exception as e:
            log.error(f"Gemini extract error in {region}: {e}")
    raise Exception("All Gemini regions exhausted for extraction")


async def gemini_analyze(biomarkers: list, name="Patient", age=30, gender="Unknown", city="Mumbai") -> dict:
    """Pass 2: biomarker data → analysis + insights + health plan."""
    if not s.GCP_PROJECT_ID:
        return _mock_analysis(biomarkers)

    import google.generativeai as genai
    from google.api_core.exceptions import ResourceExhausted

    prompt = ANALYZE_PROMPT.format(
        name=name, age=age, gender=gender, city=city,
        biomarker_json=json.dumps(biomarkers, indent=2),
    )
    for region in s.fallback_regions:
        try:
            model = genai.GenerativeModel(s.GEMINI_MODEL)
            resp = model.generate_content(
                prompt,
                generation_config=genai.GenerationConfig(temperature=0.3, max_output_tokens=16384, response_mime_type="application/json"),
            )
            result = json.loads(resp.text)
            result["_region"] = region
            result["_model"] = s.GEMINI_MODEL
            return result
        except ResourceExhausted:
            log.warning(f"Rate limited in {region}")
        except Exception as e:
            log.error(f"Gemini analyze error in {region}: {e}")
    raise Exception("All Gemini regions exhausted for analysis")


async def process_report(db: AsyncSession, order: Order, pdf_bytes: bytes, filename: str) -> Report:
    """Full pipeline: save PDF → extract → analyze → store."""
    patient = await db.get(User, order.patient_id)

    # Save file
    safe_name = f"{order.order_no}_{uuid.uuid4().hex[:6]}.pdf"
    path = os.path.join(s.UPLOAD_DIR, safe_name)
    with open(path, "wb") as f:
        f.write(pdf_bytes)

    # Create report
    report = Report(order_id=order.id, patient_id=order.patient_id, file_path=path, ai_status="processing")
    db.add(report)
    await db.flush()

    order.status = OrderStatus.PROCESSING

    try:
        # Pass 1: Extract
        extraction = await gemini_extract_pdf(pdf_bytes)
        raw_bms = extraction.get("biomarkers", [])

        # Pass 2: Analyze
        analysis = await gemini_analyze(
            raw_bms,
            name=patient.name if patient else "Patient",
            age=_age(patient.dob) if patient and patient.dob else 30,
            gender=patient.gender or "Unknown" if patient else "Unknown",
            city=patient.city or "Mumbai" if patient else "Mumbai",
        )

        # Store biomarkers
        assessments = {a["name"]: a for a in analysis.get("assessments", [])}
        for bm in raw_bms:
            a = assessments.get(bm["name"], {})
            try:
                status = BmStatus(a.get("status", "optimal"))
            except ValueError:
                status = BmStatus.OPTIMAL
            db.add(Biomarker(
                report_id=report.id, name=bm["name"], category=bm.get("category", "Other"),
                value=bm["value"], unit=bm.get("unit", ""), ref_min=bm.get("ref_min"), ref_max=bm.get("ref_max"),
                optimal_min=a.get("optimal_min"), optimal_max=a.get("optimal_max"),
                status=status, ai_note=a.get("ai_note"),
            ))

        # Store insights
        for i, ins in enumerate(analysis.get("insights", [])):
            try:
                sev = Severity(ins.get("severity", "medium"))
            except ValueError:
                sev = Severity.MEDIUM
            db.add(Insight(
                report_id=report.id, title=ins["title"], severity=sev, icon=ins.get("icon"),
                summary=ins["summary"], actions=ins.get("actions", []),
                related_biomarkers=ins.get("related_biomarkers", []),
                category=ins.get("category"), confidence=ins.get("confidence"), sort_order=i,
            ))

        # Update report
        report.ai_status = "done"
        report.prana_score = analysis.get("prana_score")
        report.bio_age = analysis.get("bio_age")
        report.grade = analysis.get("grade")
        report.health_plan = analysis.get("health_plan")
        report.ai_model = analysis.get("_model", s.GEMINI_MODEL)
        order.status = OrderStatus.COMPLETED
        order.completed_at = datetime.utcnow()

    except Exception as e:
        log.error(f"AI failed for {order.order_no}: {e}")
        report.ai_status = "failed"
        raise

    return report


def _age(dob):
    if not dob: return 30
    today = datetime.utcnow().date()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))


def _mock_extraction() -> dict:
    return {"biomarkers": [
        {"name": "Hemoglobin", "value": 13.2, "unit": "g/dL", "ref_min": 12.0, "ref_max": 17.5, "category": "Blood"},
        {"name": "Vitamin D", "value": 18.0, "unit": "ng/mL", "ref_min": 30.0, "ref_max": 100.0, "category": "Nutrients"},
        {"name": "HbA1c", "value": 5.9, "unit": "%", "ref_min": 4.0, "ref_max": 5.6, "category": "Metabolic"},
        {"name": "Fasting Glucose", "value": 108.0, "unit": "mg/dL", "ref_min": 70.0, "ref_max": 100.0, "category": "Metabolic"},
        {"name": "Total Cholesterol", "value": 195.0, "unit": "mg/dL", "ref_min": 0, "ref_max": 200.0, "category": "Heart"},
        {"name": "LDL", "value": 130.0, "unit": "mg/dL", "ref_min": 0, "ref_max": 100.0, "category": "Heart"},
        {"name": "HDL", "value": 52.0, "unit": "mg/dL", "ref_min": 40.0, "ref_max": 60.0, "category": "Heart"},
        {"name": "Triglycerides", "value": 160.0, "unit": "mg/dL", "ref_min": 0, "ref_max": 150.0, "category": "Heart"},
        {"name": "Creatinine", "value": 0.9, "unit": "mg/dL", "ref_min": 0.7, "ref_max": 1.3, "category": "Kidney"},
        {"name": "Ferritin", "value": 28.0, "unit": "ng/mL", "ref_min": 30.0, "ref_max": 400.0, "category": "Nutrients"},
        {"name": "B12", "value": 320.0, "unit": "pg/mL", "ref_min": 200.0, "ref_max": 900.0, "category": "Nutrients"},
        {"name": "hs-CRP", "value": 4.2, "unit": "mg/L", "ref_min": 0, "ref_max": 1.0, "category": "Inflammation"},
        {"name": "Insulin", "value": 14.5, "unit": "µIU/mL", "ref_min": 2.6, "ref_max": 11.1, "category": "Metabolic"},
        {"name": "TSH", "value": 3.8, "unit": "mIU/L", "ref_min": 0.4, "ref_max": 4.0, "category": "Thyroid"},
        {"name": "Cortisol", "value": 22.0, "unit": "µg/dL", "ref_min": 6.0, "ref_max": 18.0, "category": "Hormones"},
    ]}


def _mock_analysis(bms: list) -> dict:
    return {
        "prana_score": 72, "bio_age": 29, "grade": "B+",
        "assessments": [{"name": b["name"], "status": "optimal" if b.get("ref_min",0) <= b["value"] <= b.get("ref_max",999) else "elevated", "ai_note": ""} for b in bms],
        "insights": [
            {"title": "Pre-Diabetic Pattern", "severity": "high", "icon": "⚠️",
             "summary": "Fasting glucose 108, HbA1c 5.9%, insulin 14.5 — insulin resistance detected.",
             "actions": ["Replace rice with millets", "Walk 20min after meals", "Retest HbA1c in 8 weeks"],
             "related_biomarkers": ["HbA1c", "Fasting Glucose", "Insulin"], "category": "metabolic", "confidence": 0.95},
            {"title": "Vitamin D Deficiency", "severity": "high", "icon": "☀️",
             "summary": "Vitamin D at 18 ng/mL — critically low. 77% of Indians are deficient.",
             "actions": ["D3 60K IU/week × 8 weeks", "Morning sunlight 15 min", "Take with fatty meal"],
             "related_biomarkers": ["Vitamin D"], "category": "nutrition", "confidence": 0.98},
            {"title": "Inflammation Elevated", "severity": "high", "icon": "🔥",
             "summary": "hs-CRP 4.2 mg/L — 4× above optimal. Drives heart disease and aging.",
             "actions": ["Omega-3 2g daily", "Cut seed oils → use mustard oil/ghee", "Turmeric + black pepper daily"],
             "related_biomarkers": ["hs-CRP"], "category": "inflammation", "confidence": 0.92},
        ],
        "health_plan": {
            "diet": ["Millets over rice", "2 servings dal daily", "Daily almonds + walnuts", "Turmeric in every meal"],
            "supplements": ["Vit D3 60K IU/wk then 2K daily", "Iron bisglycinate 25mg", "Omega-3 2g EPA+DHA", "Ashwagandha 600mg"],
            "lifestyle": ["30min walk after meals", "Morning sunlight 15min", "Pranayama 10min daily", "Sleep by 10 PM"],
            "followup": ["HbA1c + insulin in 8 weeks", "Vitamin D in 12 weeks", "hs-CRP in 3 months"],
        },
        "_model": "mock", "_region": "local",
    }
