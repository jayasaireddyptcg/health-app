"""refresh sessions, audit log, trial, order payment fields, lab booking fee

Revision ID: b2c8e1f4a9d0
Revises: 9f3b4c2a7d19
Create Date: 2026-04-14

Idempotent: safe if SQLAlchemy create_all() already created tables/columns (dev bootstrap).
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect
from sqlalchemy.dialects import postgresql


revision = "b2c8e1f4a9d0"
down_revision = "9f3b4c2a7d19"
branch_labels = None
depends_on = None


def _insp():
    return inspect(op.get_bind())


def _has_table(name: str) -> bool:
    return _insp().has_table(name)


def _has_column(table: str, column: str) -> bool:
    if not _has_table(table):
        return False
    return any(c["name"] == column for c in _insp().get_columns(table))


def _has_index(table: str, index_name: str) -> bool:
    if not _has_table(table):
        return False
    for ix in _insp().get_indexes(table):
        if ix.get("name") == index_name:
            return True
    return False


def upgrade():
    if not _has_column("users", "trial_ends_at"):
        op.add_column("users", sa.Column("trial_ends_at", sa.DateTime(), nullable=True))
    if not _has_column("labs", "booking_lab_fee_inr"):
        op.add_column("labs", sa.Column("booking_lab_fee_inr", sa.Float(), nullable=False, server_default="0"))

    if not _has_column("orders", "platform_fee_inr"):
        op.add_column("orders", sa.Column("platform_fee_inr", sa.Float(), nullable=False, server_default="0"))
    if not _has_column("orders", "lab_fee_inr"):
        op.add_column("orders", sa.Column("lab_fee_inr", sa.Float(), nullable=False, server_default="0"))
    if not _has_column("orders", "currency"):
        op.add_column("orders", sa.Column("currency", sa.String(length=10), nullable=False, server_default="INR"))
    if not _has_column("orders", "payment_status"):
        op.add_column("orders", sa.Column("payment_status", sa.String(length=20), nullable=False, server_default="pending"))
    if not _has_column("orders", "razorpay_order_id"):
        op.add_column("orders", sa.Column("razorpay_order_id", sa.String(length=255), nullable=True))
    if not _has_column("orders", "booking_payment_id"):
        op.add_column("orders", sa.Column("booking_payment_id", sa.String(length=255), nullable=True))

    if _has_table("orders") and not _has_index("orders", "ix_orders_razorpay_order_id"):
        op.create_index("ix_orders_razorpay_order_id", "orders", ["razorpay_order_id"])

    if not _has_table("refresh_sessions"):
        op.create_table(
            "refresh_sessions",
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column("user_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("token_hash", sa.String(length=64), nullable=False),
            sa.Column("expires_at", sa.DateTime(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("revoked_at", sa.DateTime(), nullable=True),
            sa.Column("ip", sa.String(length=45), nullable=True),
            sa.Column("user_agent", sa.String(length=512), nullable=True),
        )
    if _has_table("refresh_sessions"):
        if not _has_index("refresh_sessions", "ix_refresh_sessions_user_id"):
            op.create_index("ix_refresh_sessions_user_id", "refresh_sessions", ["user_id"])
        if not _has_index("refresh_sessions", "uq_refresh_sessions_token_hash"):
            op.create_index(
                "uq_refresh_sessions_token_hash",
                "refresh_sessions",
                ["token_hash"],
                unique=True,
            )

    if not _has_table("audit_logs"):
        op.create_table(
            "audit_logs",
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column("actor_user_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("action", sa.String(length=120), nullable=False),
            sa.Column("target_type", sa.String(length=80), nullable=True),
            sa.Column("target_id", sa.String(length=80), nullable=True),
            sa.Column("ip", sa.String(length=45), nullable=True),
            sa.Column("user_agent", sa.String(length=512), nullable=True),
            sa.Column("before_json", postgresql.JSON(astext_type=sa.Text()), nullable=True),
            sa.Column("after_json", postgresql.JSON(astext_type=sa.Text()), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
        )
    if _has_table("audit_logs"):
        if not _has_index("audit_logs", "ix_audit_logs_actor_user_id"):
            op.create_index("ix_audit_logs_actor_user_id", "audit_logs", ["actor_user_id"])
        if not _has_index("audit_logs", "ix_audit_logs_action"):
            op.create_index("ix_audit_logs_action", "audit_logs", ["action"])
        if not _has_index("audit_logs", "ix_audit_logs_created_at"):
            op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"])


def downgrade():
    if _has_table("audit_logs"):
        for ix in ("ix_audit_logs_created_at", "ix_audit_logs_action", "ix_audit_logs_actor_user_id"):
            if _has_index("audit_logs", ix):
                op.drop_index(ix, table_name="audit_logs")
        op.drop_table("audit_logs")

    if _has_table("refresh_sessions"):
        if _has_index("refresh_sessions", "uq_refresh_sessions_token_hash"):
            op.drop_index("uq_refresh_sessions_token_hash", table_name="refresh_sessions")
        if _has_index("refresh_sessions", "ix_refresh_sessions_user_id"):
            op.drop_index("ix_refresh_sessions_user_id", table_name="refresh_sessions")
        op.drop_table("refresh_sessions")

    if _has_table("orders"):
        if _has_index("orders", "ix_orders_razorpay_order_id"):
            op.drop_index("ix_orders_razorpay_order_id", table_name="orders")
        for col in (
            "booking_payment_id",
            "razorpay_order_id",
            "payment_status",
            "currency",
            "lab_fee_inr",
            "platform_fee_inr",
        ):
            if _has_column("orders", col):
                op.drop_column("orders", col)

    if _has_column("labs", "booking_lab_fee_inr"):
        op.drop_column("labs", "booking_lab_fee_inr")
    if _has_column("users", "trial_ends_at"):
        op.drop_column("users", "trial_ends_at")
