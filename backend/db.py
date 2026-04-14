"""Prāna Health — Database + Models (single file)"""
import uuid
from datetime import datetime, date
from enum import Enum as PyEnum

from sqlalchemy import (
    Column, String, Integer, Float, Boolean, Text, DateTime, Date,
    ForeignKey, Enum, JSON, Index,
)
from sqlalchemy.dialects.postgresql import UUID, ARRAY
from sqlalchemy.orm import relationship, DeclarativeBase
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from config import get_settings

s = get_settings()

engine = create_async_engine(s.DATABASE_URL, pool_size=10, pool_pre_ping=True, echo=s.DEBUG)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with async_session() as db:
        try:
            yield db
            await db.commit()
        except Exception:
            await db.rollback()
            raise


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


# ── Enums ──

class Role(str, PyEnum):
    PATIENT = "patient"
    LAB = "lab"
    ADMIN = "admin"

class Plan(str, PyEnum):
    ANNUAL = "annual"
    BIANNUAL = "biannual"

class SubStatus(str, PyEnum):
    ACTIVE = "active"
    PENDING = "pending"
    EXPIRED = "expired"
    CANCELLED = "cancelled"
    FAILED = "failed"

class OrderStatus(str, PyEnum):
    PENDING = "pending"
    SCHEDULED = "scheduled"
    SAMPLE_COLLECTED = "sample_collected"
    PROCESSING = "processing"
    COMPLETED = "completed"
    CANCELLED = "cancelled"

class DrawType(str, PyEnum):
    LAB_VISIT = "lab_visit"
    HOME = "home_collection"

class BmStatus(str, PyEnum):
    OPTIMAL = "optimal"
    BORDERLINE = "borderline"
    ELEVATED = "elevated"
    LOW = "low"
    HIGH = "high"
    CRITICAL = "critical"

class Severity(str, PyEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


# ── Models ──

class User(Base):
    __tablename__ = "users"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    phone = Column(String(20), unique=True, nullable=True)
    password_hash = Column(String(255), nullable=False)
    name = Column(String(255), nullable=False)
    role = Column(Enum(Role), nullable=False, default=Role.PATIENT)
    city = Column(String(100), nullable=True)
    pincode = Column(String(10), nullable=True)
    dob = Column(Date, nullable=True)
    gender = Column(String(20), nullable=True)
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    # Patient trial: set on first auth success (login/register); UTC end of window.
    trial_ends_at = Column(DateTime, nullable=True)

    subscriptions = relationship("Subscription", back_populates="user", lazy="selectin")
    orders = relationship("Order", back_populates="patient", foreign_keys="Order.patient_id", lazy="selectin")
    refresh_sessions = relationship("RefreshSession", back_populates="user", lazy="selectin")


class Lab(Base):
    __tablename__ = "labs"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), unique=True, nullable=False)
    name = Column(String(255), nullable=False)
    license_no = Column(String(100), nullable=True)
    address = Column(Text, nullable=True)
    city = Column(String(100), nullable=False, index=True)
    pincode = Column(String(10), nullable=True)
    service_pincodes = Column(ARRAY(String), default=[])
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    phone = Column(String(20), nullable=True)
    email = Column(String(255), nullable=True)
    home_collection = Column(Boolean, default=False)
    home_fee = Column(Float, default=199.0)
    # Per-booking lab charge (INR) shown at checkout with platform fee.
    booking_lab_fee_inr = Column(Float, nullable=False, default=0.0)
    is_verified = Column(Boolean, default=False)
    rating = Column(Float, default=0.0)
    total_orders = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", lazy="selectin")
    orders = relationship("Order", back_populates="lab", lazy="selectin")

    __table_args__ = (Index("idx_lab_geo", "lat", "lng"),)


class Subscription(Base):
    __tablename__ = "subscriptions"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    plan = Column(Enum(Plan), nullable=False)
    status = Column(Enum(SubStatus), default=SubStatus.ACTIVE)
    amount = Column(Float, nullable=False)
    starts_at = Column(DateTime, nullable=True)
    expires_at = Column(DateTime, nullable=True)
    draws_total = Column(Integer, default=1)
    draws_used = Column(Integer, default=0)
    # Razorpay recurring subscription identifiers (set once we create it at Razorpay).
    razorpay_subscription_id = Column(String(255), nullable=True, unique=True)
    razorpay_customer_id = Column(String(255), nullable=True)
    razorpay_payment_id = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="subscriptions")

    __table_args__ = (Index("idx_sub_user", "user_id", "status"),)


class Order(Base):
    __tablename__ = "orders"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_no = Column(String(20), unique=True, nullable=False, index=True)
    patient_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    lab_id = Column(UUID(as_uuid=True), ForeignKey("labs.id"), nullable=True)
    sub_id = Column(UUID(as_uuid=True), ForeignKey("subscriptions.id"), nullable=True)
    status = Column(Enum(OrderStatus), default=OrderStatus.PENDING)
    draw_type = Column(Enum(DrawType), default=DrawType.LAB_VISIT)
    preferred_date = Column(Date, nullable=True)
    preferred_time = Column(String(50), nullable=True)
    address = Column(Text, nullable=True)
    pincode = Column(String(10), nullable=True)
    city = Column(String(100), nullable=True)
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    notes = Column(Text, nullable=True)
    home_fee = Column(Float, default=0.0)
    # Booking checkout (two logical line items; single Razorpay order amount = sum in paise).
    platform_fee_inr = Column(Float, nullable=False, default=0.0)
    lab_fee_inr = Column(Float, nullable=False, default=0.0)
    currency = Column(String(10), nullable=False, default="INR")
    payment_status = Column(String(20), nullable=False, default="pending")  # pending | paid | failed
    razorpay_order_id = Column(String(255), nullable=True, index=True)
    booking_payment_id = Column(String(255), nullable=True)
    collected_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    patient = relationship("User", back_populates="orders", foreign_keys=[patient_id])
    lab = relationship("Lab", back_populates="orders")
    report = relationship("Report", back_populates="order", uselist=False)

    __table_args__ = (Index("idx_order_patient", "patient_id", "status"),)


class Report(Base):
    __tablename__ = "reports"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_id = Column(UUID(as_uuid=True), ForeignKey("orders.id"), unique=True, nullable=False)
    patient_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    file_path = Column(String(500), nullable=True)
    ai_status = Column(String(30), default="pending")  # pending | processing | done | failed
    ai_model = Column(String(100), nullable=True)
    prana_score = Column(Float, nullable=True)
    bio_age = Column(Float, nullable=True)
    grade = Column(String(5), nullable=True)
    # Health plan stored as JSON right on the report — no separate table needed
    health_plan = Column(JSON, nullable=True)  # {diet:[], supplements:[], lifestyle:[], followup:[]}
    created_at = Column(DateTime, default=datetime.utcnow)

    order = relationship("Order", back_populates="report")
    biomarkers = relationship("Biomarker", back_populates="report", lazy="selectin")
    insights = relationship("Insight", back_populates="report", lazy="selectin", order_by="Insight.sort_order")


class RefreshSession(Base):
    __tablename__ = "refresh_sessions"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    revoked_at = Column(DateTime, nullable=True)
    ip = Column(String(45), nullable=True)
    user_agent = Column(String(512), nullable=True)

    user = relationship("User", back_populates="refresh_sessions")


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    actor_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    action = Column(String(120), nullable=False, index=True)
    target_type = Column(String(80), nullable=True)
    target_id = Column(String(80), nullable=True)
    ip = Column(String(45), nullable=True)
    user_agent = Column(String(512), nullable=True)
    before_json = Column(JSON, nullable=True)
    after_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class Biomarker(Base):
    __tablename__ = "biomarkers"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    report_id = Column(UUID(as_uuid=True), ForeignKey("reports.id"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    category = Column(String(100), nullable=False)
    value = Column(Float, nullable=False)
    unit = Column(String(50), nullable=False)
    ref_min = Column(Float, nullable=True)
    ref_max = Column(Float, nullable=True)
    optimal_min = Column(Float, nullable=True)
    optimal_max = Column(Float, nullable=True)
    status = Column(Enum(BmStatus), nullable=False)
    ai_note = Column(Text, nullable=True)

    report = relationship("Report", back_populates="biomarkers")


class Insight(Base):
    __tablename__ = "insights"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    report_id = Column(UUID(as_uuid=True), ForeignKey("reports.id"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    severity = Column(Enum(Severity), nullable=False)
    icon = Column(String(10), nullable=True)
    summary = Column(Text, nullable=False)
    actions = Column(JSON, default=[])
    related_biomarkers = Column(ARRAY(String), default=[])
    category = Column(String(100), nullable=True)
    confidence = Column(Float, nullable=True)
    sort_order = Column(Integer, default=0)

    report = relationship("Report", back_populates="insights")
