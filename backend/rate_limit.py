"""In-process sliding window for POST /auth/refresh (per client IP). Not shared across workers."""
from __future__ import annotations

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, Request

_lock = Lock()
_ip_window: dict[str, deque[float]] = defaultdict(deque)


def client_ip_for_rate_limit(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()[:64] or "unknown"
    if request.client and request.client.host:
        return request.client.host[:64]
    return "unknown"


def assert_refresh_ip_rate(request: Request, max_per_hour: int) -> None:
    if max_per_hour <= 0:
        return
    ip = client_ip_for_rate_limit(request)
    now = time.monotonic()
    with _lock:
        q = _ip_window[ip]
        while q and now - q[0] > 3600.0:
            q.popleft()
        if len(q) >= max_per_hour:
            raise HTTPException(
                status_code=429,
                detail=f"Refresh rate limit exceeded ({max_per_hour}/hour per IP).",
            )
        q.append(now)
