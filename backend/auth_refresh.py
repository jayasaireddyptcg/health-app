"""HttpOnly refresh cookie: opaque token, DB-backed rotation."""
from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta
from typing import Optional, Tuple
from uuid import UUID

from fastapi import Request, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from config import get_settings
from db import RefreshSession, User

COOKIE_NAME = "prana_refresh"


def hash_refresh(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def new_refresh_raw() -> str:
    return secrets.token_urlsafe(48)


def client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()[:45]
    if request.client:
        return (request.client.host or "")[:45]
    return ""


async def create_refresh_session(db: AsyncSession, user_id: UUID, request: Request) -> str:
    s = get_settings()
    raw = new_refresh_raw()
    row = RefreshSession(
        user_id=user_id,
        token_hash=hash_refresh(raw),
        expires_at=datetime.utcnow() + timedelta(days=s.REFRESH_TOKEN_DAYS),
        ip=client_ip(request) or None,
        user_agent=(request.headers.get("user-agent") or "")[:512] or None,
    )
    db.add(row)
    await db.flush()
    return raw


def attach_refresh_cookie(response: Response, raw: str) -> None:
    s = get_settings()
    response.set_cookie(
        key=COOKIE_NAME,
        value=raw,
        max_age=s.REFRESH_TOKEN_DAYS * 86400,
        path=AUTH_PATH,
        httponly=True,
        secure=s.cookie_secure,
        samesite=s.cookie_samesite,
        domain=s.COOKIE_DOMAIN or None,
    )


def clear_refresh_cookie(response: Response) -> None:
    s = get_settings()
    response.set_cookie(
        key=COOKIE_NAME,
        value="",
        max_age=0,
        path=AUTH_PATH,
        httponly=True,
        secure=s.cookie_secure,
        samesite=s.cookie_samesite,
        domain=s.COOKIE_DOMAIN or None,
    )


async def resolve_refresh_session(
    db: AsyncSession, raw: Optional[str]
) -> Optional[Tuple[RefreshSession, User]]:
    if not raw or not raw.strip():
        return None
    h = hash_refresh(raw.strip())
    r = await db.execute(
        select(RefreshSession).where(
            RefreshSession.token_hash == h,
            RefreshSession.revoked_at.is_(None),
        )
    )
    sess = r.scalar_one_or_none()
    if not sess:
        return None
    if sess.expires_at < datetime.utcnow():
        return None
    user = await db.get(User, sess.user_id)
    if not user or not user.is_active:
        return None
    return sess, user


async def revoke_session(db: AsyncSession, sess: RefreshSession) -> None:
    sess.revoked_at = datetime.utcnow()
    await db.flush()


async def refresh_count_last_hour(db: AsyncSession, user_id: UUID) -> int:
    since = datetime.utcnow() - timedelta(hours=1)
    q = await db.execute(
        select(func.count())
        .select_from(RefreshSession)
        .where(RefreshSession.user_id == user_id, RefreshSession.created_at >= since)
    )
    return int(q.scalar() or 0)


async def revoke_all_user_sessions(db: AsyncSession, user_id: UUID) -> None:
    r = await db.execute(
        select(RefreshSession).where(
            RefreshSession.user_id == user_id,
            RefreshSession.revoked_at.is_(None),
        )
    )
    now = datetime.utcnow()
    for sess in r.scalars().all():
        sess.revoked_at = now
    await db.flush()
