"""Running on a serverless host (Vercel): shared rate limits, the reminder trigger, and what stays off."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi import HTTPException

from app.core import rate_limit
from app.core.config import get_settings
from app.core.rate_limit import RateLimiter, prune_hits
from app.models import RateLimitHit
from app.services import reminders
from tests.conftest import TestSession, register, vapid_pair

SECRET = "x" * 40


@pytest.fixture
def shared_limits(monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_STORE", "db")
    get_settings.cache_clear()
    monkeypatch.setattr(rate_limit, "session_factory", TestSession)


@pytest.fixture
def cron(monkeypatch):
    monkeypatch.setenv("CRON_SECRET", SECRET)
    get_settings.cache_clear()


def test_vercel_marks_the_app_serverless(monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)
    get_settings.cache_clear()
    assert get_settings().is_serverless is False
    monkeypatch.setenv("VERCEL", "1")
    get_settings.cache_clear()
    assert get_settings().is_serverless is True


def test_no_background_reminder_loop_when_serverless(monkeypatch):
    from app import main

    monkeypatch.setenv("VAPID_PRIVATE_KEY", "k" * 43)
    monkeypatch.setenv("VAPID_PUBLIC_KEY", "p" * 87)
    monkeypatch.setattr(main.settings, "environment", "development")
    monkeypatch.delenv("VERCEL", raising=False)
    get_settings.cache_clear()
    assert main.reminders_in_process() is True
    monkeypatch.setenv("VERCEL", "1")
    get_settings.cache_clear()
    assert main.reminders_in_process() is False


def test_shared_limit_counts_in_the_database_and_is_per_key(shared_limits):
    limiter = RateLimiter(limit=3, window_seconds=60)
    for _ in range(3):
        limiter.hit("login:asha@example.com")
    with pytest.raises(HTTPException) as e:
        limiter.hit("login:asha@example.com")
    assert e.value.status_code == 429
    limiter.hit("login:someone-else@example.com")  # another key is unaffected
    # A second limiter object (another serverless copy) sees the same count: memory is not involved.
    with pytest.raises(HTTPException):
        RateLimiter(limit=3, window_seconds=60).hit("login:asha@example.com")


def test_shared_limit_stores_only_hashes(shared_limits):
    RateLimiter(limit=5, window_seconds=60).hit("login:asha@example.com")
    with TestSession() as db:
        keys = [h.key for h in db.query(RateLimitHit)]
    assert len(keys) == 1 and len(keys[0]) == 64 and "asha" not in keys[0] and "@" not in keys[0]


def test_hits_outside_the_window_do_not_count_and_old_ones_are_pruned(shared_limits):
    limiter = RateLimiter(limit=2, window_seconds=60)
    key = rate_limit._digest("k")
    with TestSession() as db:
        db.add_all([RateLimitHit(key=key, hit_at=datetime.now(UTC) - timedelta(seconds=120)) for _ in range(5)])
        db.add(RateLimitHit(key="f" * 64, hit_at=datetime.now(UTC) - timedelta(hours=3)))
        db.commit()
    limiter.hit("k")
    limiter.hit("k")  # the five old hits were outside the window
    with pytest.raises(HTTPException):
        limiter.hit("k")
    with TestSession() as db:
        removed = prune_hits(db)
        db.commit()
        assert removed >= 1 and db.query(RateLimitHit).filter(RateLimitHit.key == "f" * 64).count() == 0


def test_login_is_blocked_after_too_many_tries_even_across_copies(client, shared_limits):
    register(client, "owner@example.com")
    client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": client.cookies.get("sm_csrf") or ""})
    codes = [client.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": "wrong-password"}).status_code for _ in range(12)]
    assert 429 in codes and codes[0] == 401
    # "Another copy" starts with empty memory but the same database: still blocked.
    from app.core.rate_limit import account_limiter, auth_limiter
    auth_limiter._hits.clear(); account_limiter._hits.clear()
    assert client.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": "longpassword"}).status_code == 429


def test_cron_endpoint_is_off_without_a_secret(client):
    assert client.get("/api/v1/internal/reminders/run").status_code == 404
    assert client.post("/api/v1/internal/reminders/run", headers={"Authorization": "Bearer anything"}).status_code == 404


def test_cron_endpoint_needs_the_exact_secret(client, cron):
    assert client.get("/api/v1/internal/reminders/run").status_code == 401
    assert client.get("/api/v1/internal/reminders/run", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert client.get("/api/v1/internal/reminders/run", headers={"Authorization": f"Basic {SECRET}"}).status_code == 401
    ok = client.get("/api/v1/internal/reminders/run", headers={"Authorization": f"Bearer {SECRET}"})
    assert ok.status_code == 200 and ok.json()["ok"] is True and ok.json()["reminders_enabled"] is False and ok.json()["sent"] == 0
    assert client.post("/api/v1/internal/reminders/run", headers={"Authorization": f"Bearer {SECRET}"}).status_code == 200  # POST works too


def test_cron_endpoint_sends_due_reminders(client, cron, monkeypatch):
    from tests.test_reminders import GOOD, KEYS, IST, make_task
    from tests.conftest import csrf
    from datetime import time
    from zoneinfo import ZoneInfo

    private, public = vapid_pair()
    monkeypatch.setenv("VAPID_PRIVATE_KEY", private)
    monkeypatch.setenv("VAPID_PUBLIC_KEY", public)
    get_settings.cache_clear()
    register(client)
    client.post("/api/v1/notifications/subscribe", json={"endpoint": GOOD, "keys": KEYS}, headers=csrf(client))
    day = datetime.now(IST).date()
    make_task(client, day, "09:00")
    start = datetime.combine(day, time(9, 0), tzinfo=ZoneInfo("Asia/Kolkata"))
    sent = []
    monkeypatch.setattr(reminders, "send_web_push", lambda sub, payload: sent.append(payload) or True)
    real_now = datetime.now
    monkeypatch.setattr(reminders, "datetime", type("D", (datetime,), {"now": classmethod(lambda cls, tz=None: (start - timedelta(minutes=5)).astimezone(tz or UTC))}))
    r = client.get("/api/v1/internal/reminders/run", headers={"Authorization": f"Bearer {SECRET}"})
    assert r.status_code == 200 and r.json()["sent"] == 1 and "Revise OOP" in sent[0]["title"]
    # Calling the endpoint again (schedulers retry) never double-sends.
    assert client.get("/api/v1/internal/reminders/run", headers={"Authorization": f"Bearer {SECRET}"}).json()["sent"] == 0


def test_production_refuses_a_short_cron_secret(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("SECRET_KEY", "s" * 40)
    monkeypatch.setenv("COOKIE_SECURE", "true")
    monkeypatch.setenv("FRONTEND_ORIGIN", "https://studymate.example")
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://u:p@h/db")
    monkeypatch.setenv("CRON_SECRET", "too-short")
    get_settings.cache_clear()
    with pytest.raises(RuntimeError, match="CRON_SECRET"):
        get_settings().check_production_safety()
    monkeypatch.setenv("CRON_SECRET", "c" * 30)
    get_settings.cache_clear()
    get_settings().check_production_safety()


def test_root_requirements_match_the_backend_so_vercel_installs_the_same():
    from pathlib import Path

    root = Path(__file__).resolve().parents[2] / "requirements.txt"
    backend = Path(__file__).resolve().parents[1] / "requirements.txt"
    assert root.read_text() == backend.read_text(), "run: cp backend/requirements.txt requirements.txt"


def test_serverless_limits_use_the_visitors_address_not_the_platforms(monkeypatch):
    from starlette.requests import Request

    def req(headers):
        return Request({"type": "http", "method": "POST", "path": "/api/v1/auth/login", "headers": [(k.encode(), v.encode()) for k, v in headers.items()], "client": ("10.0.0.1", 1234)})

    monkeypatch.delenv("VERCEL", raising=False)
    get_settings.cache_clear()
    assert rate_limit.client_ip(req({"x-forwarded-for": "203.0.113.9"})) == "10.0.0.1"  # not serverless: ignore the header
    monkeypatch.setenv("VERCEL", "1")
    get_settings.cache_clear()
    assert rate_limit.client_ip(req({"x-vercel-forwarded-for": "203.0.113.9", "x-forwarded-for": "198.51.100.1"})) == "203.0.113.9"
    assert rate_limit.client_ip(req({"x-forwarded-for": "198.51.100.1, 10.1.1.1"})) == "198.51.100.1"
    assert rate_limit.client_ip(req({})) == "10.0.0.1"


def test_anything_on_vercel_gets_the_strict_production_checks(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("ENVIRONMENT", "development")  # forgot to set production
    monkeypatch.setenv("SECRET_KEY", "dev-only-insecure-secret-do-not-use-in-production")
    monkeypatch.setenv("DATABASE_URL", "sqlite:///./x.db")
    get_settings.cache_clear()
    assert get_settings().is_production is True
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        get_settings().check_production_safety()


def test_serverless_postgres_engine_has_no_pool_and_no_prepared_statements():
    """Checked in a fresh process: the engine is built once, when app.core.db is imported."""
    import os
    import subprocess
    import sys

    code = "from app.core.db import engine; print(type(engine.pool).__name__, engine.dialect.name)"
    env = {**os.environ, "VERCEL": "1", "DATABASE_URL": "postgresql+psycopg://u:p@localhost:6543/db", "PYTHONPATH": "."}
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, env=env, check=True, cwd=str(__import__("pathlib").Path(__file__).resolve().parents[1])).stdout.split()
    assert out == ["NullPool", "postgresql"]
    env.pop("VERCEL")
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, env=env, check=True, cwd=str(__import__("pathlib").Path(__file__).resolve().parents[1])).stdout.split()
    assert out == ["QueuePool", "postgresql"]  # a normal server keeps a small pool
