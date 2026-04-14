"""Refresh endpoint IP rate limit (in-process window)."""
import random
from unittest.mock import Mock

import pytest
from fastapi import HTTPException

from rate_limit import assert_refresh_ip_rate


def _mock_req(host: str) -> Mock:
    req = Mock()
    req.headers = {}
    req.client = Mock()
    req.client.host = host
    return req


def test_refresh_ip_rate_allows_under_cap():
    host = f"10.1.{random.randint(0, 255)}.{random.randint(1, 250)}"
    req = _mock_req(host)
    for _ in range(5):
        assert_refresh_ip_rate(req, max_per_hour=60)


def test_refresh_ip_rate_blocks_over_cap():
    host = f"10.2.{random.randint(0, 255)}.{random.randint(1, 250)}"
    req = _mock_req(host)
    for _ in range(3):
        assert_refresh_ip_rate(req, max_per_hour=3)
    with pytest.raises(HTTPException) as ei:
        assert_refresh_ip_rate(req, max_per_hour=3)
    assert ei.value.status_code == 429
