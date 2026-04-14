"""add razorpay subscription fields + pending/failed statuses

Revision ID: 9f3b4c2a7d19
Revises: 443193542447
Create Date: 2026-03-23
"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "9f3b4c2a7d19"
down_revision = "443193542447"
branch_labels = None
depends_on = None


def upgrade():
    # Subscription metadata needed for webhook verification.
    op.add_column(
        "subscriptions",
        sa.Column("razorpay_subscription_id", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "subscriptions",
        sa.Column("razorpay_customer_id", sa.String(length=255), nullable=True),
    )
    op.create_index(
        "uq_sub_razorpay_subscription_id",
        "subscriptions",
        ["razorpay_subscription_id"],
        unique=True,
    )

    # Extend the existing enum used for Subscription.status.
    # Note: Postgres does not support removing enum values in downgrade reliably.
    op.execute("ALTER TYPE substatus ADD VALUE 'PENDING'")
    op.execute("ALTER TYPE substatus ADD VALUE 'FAILED'")


def downgrade():
    # Best-effort downgrade (enum values can't be removed reliably).
    op.drop_index("uq_sub_razorpay_subscription_id", table_name="subscriptions")
    op.drop_column("subscriptions", "razorpay_customer_id")
    op.drop_column("subscriptions", "razorpay_subscription_id")
    # enum values left as-is

