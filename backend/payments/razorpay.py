"""
Razorpay Subscriptions integration helpers.

Responsibilities:
- Create Razorpay recurring subscriptions for our internal `Subscription`.
- Verify Razorpay webhook signatures using the configured webhook secret.
- Update internal Subscription status based on webhook event types.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from config import get_settings
from db import Subscription, SubStatus

log = logging.getLogger("prana")


def _parse_webhook_signature(signature_header: Optional[str]) -> Optional[str]:
    """
    Razorpay webhook signature header is usually in the form: "sha256=<hex_digest>".
    Return just the hex digest part.
    """
    if not signature_header:
        return None
    signature_header = signature_header.strip()
    if signature_header.startswith("sha256="):
        return signature_header.split("sha256=", 1)[1]
    return signature_header


def verify_webhook_signature(*, body: bytes, signature_header: Optional[str], secret: str) -> bool:
    """
    Verify webhook signature authenticity.

    Razorpay expects SHA256 HMAC with the webhook secret.
    """
    provided = _parse_webhook_signature(signature_header)
    if not provided:
        return False

    computed = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(computed, provided)


def extract_subscription_id(event: dict[str, Any]) -> Optional[str]:
    """
    Best-effort extraction of Razorpay subscription id from webhook payload.

    Razorpay docs state the payload contains the subscription entity.
    In practice it often lives at event['payload']['subscription']['id'].
    """
    payload = event.get("payload") or {}

    if isinstance(payload, dict):
        # Common shape: payload.subscription.id
        sub = payload.get("subscription")
        if isinstance(sub, dict) and sub.get("id"):
            return str(sub["id"])

        # Fallback: sometimes payload itself is subscription-ish
        if payload.get("id") and isinstance(payload.get("id"), str):
            return payload["id"]

    return None


def extract_period_times(event: dict[str, Any]) -> tuple[Optional[datetime], Optional[datetime]]:
    """
    Extract current_period_start/current_period_end as datetime if present.
    """
    payload = event.get("payload") or {}
    sub = payload.get("subscription") if isinstance(payload, dict) else None

    if not isinstance(sub, dict):
        return (None, None)

    start_ts = sub.get("current_start") or sub.get("current_period_start")
    end_ts = sub.get("current_end") or sub.get("current_period_end")
    if not isinstance(start_ts, int) or not isinstance(end_ts, int):
        return (None, None)

    start_dt = datetime.fromtimestamp(start_ts, tz=timezone.utc)
    end_dt = datetime.fromtimestamp(end_ts, tz=timezone.utc)
    return (start_dt, end_dt)


async def apply_subscription_webhook_event(
    *,
    db: AsyncSession,
    event: dict[str, Any],
) -> bool:
    """
    Update internal Subscription based on the incoming webhook event.
    Returns True if we updated a record (or if the event is safely ignorable).
    """
    event_type = str(event.get("event") or "").lower()
    razorpay_subscription_id = extract_subscription_id(event)
    if not razorpay_subscription_id:
        log.warning("Razorpay webhook: missing subscription id in event payload")
        return False

    q = await db.execute(
        select(Subscription).where(Subscription.razorpay_subscription_id == razorpay_subscription_id)
    )
    sub = q.scalar_one_or_none()
    if not sub:
        # The subscription might have been created before we started tracking, or wrong account keys.
        log.warning(
            "Razorpay webhook: no matching internal subscription for razorpay_subscription_id=%s",
            razorpay_subscription_id,
        )
        return False

    # Map event types to our internal statuses.
    if "activated" in event_type:
        sub.status = SubStatus.ACTIVE
    elif "cancelled" in event_type or "halted" in event_type:
        sub.status = SubStatus.CANCELLED
    elif "failed" in event_type:
        sub.status = SubStatus.FAILED
    else:
        # Other events (charged, completed, updated, pending...) do not change our subscription activation state.
        # We keep it idempotent by returning without changing status.
        return True

    # For activation-related events, update billing period timestamps if present.
    starts_at, expires_at = extract_period_times(event)
    if starts_at:
        # Store in UTC (datetime aware); SQLAlchemy can handle timezone-naive columns as UTC in most setups.
        sub.starts_at = starts_at.replace(tzinfo=None)
    if expires_at:
        sub.expires_at = expires_at.replace(tzinfo=None)

    await db.flush()
    return True


def create_razorpay_client():
    """
    Create a Razorpay client instance.
    """
    # Imported lazily so unit tests / linting don't require the dependency at import time.
    import razorpay

    s = get_settings()
    return razorpay.Client(auth=(s.RAZORPAY_KEY_ID, s.RAZORPAY_KEY_SECRET))


def create_razorpay_subscription(*, plan_rzp_id: str, total_count: int = 1) -> dict[str, Any]:
    """
    Create a Razorpay recurring subscription and return the API response.
    """
    client = create_razorpay_client()
    # Razorpay API: POST /v1/subscriptions
    # Required: plan_id + total_count
    return client.subscription.create(
        {
            "plan_id": plan_rzp_id,
            "total_count": total_count,
            "quantity": 1,
            "customer_notify": 1,
        }
    )

