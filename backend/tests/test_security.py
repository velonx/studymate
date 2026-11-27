import uuid
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.api.v1.auth import auth_limiter
from app.core.config import DEV_SECRET, Settings, get_settings
from app.main import app
from app.models import Feedback, Mistake, Note, Planner, Profile, StudyTask, Subject, Topic, User
from tests.conftest import TestSession, csrf, register


def test_security_headers_on_api_responses(client):
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert "frame-ancestors 'none'" in r.headers["content-security-policy"]
    assert r.headers["cache-control"] == "no-store"


def test_signup_requires_terms_and_valid_invite_when_beta_is_closed(client, monkeypatch):
    body = {"full_name": "Asha", "email": "a@example.com", "password": "longpassword"}
    assert client.post("/api/v1/auth/register", json=body).status_code == 422  # terms not accepted

    monkeypatch.setenv("BETA_INVITE_CODES", "STUDY-2026, friends")
    get_settings.cache_clear()
    body["accept_terms"] = True
    assert client.post("/api/v1/auth/register", json=body).status_code == 403
    assert client.post("/api/v1/auth/register", json={**body, "invite_code": "nope"}).status_code == 403
    r = client.post("/api/v1/auth/register", json={**body, "invite_code": " study-2026 "})
    assert r.status_code == 201, r.text


def test_sign_out_everywhere_revokes_stolen_tokens(client):
    register(client)
    thief = TestClient(app, cookies=dict(client.cookies))
    assert thief.get("/api/v1/auth/me").status_code == 200

    assert client.post("/api/v1/auth/logout-all", headers=csrf(client)).status_code == 204
    assert thief.get("/api/v1/auth/me").status_code == 401
    assert thief.post("/api/v1/auth/refresh", headers=csrf(thief)).status_code == 401
    # Signing in again works and issues tokens for the new session version.
    assert client.post("/api/v1/auth/login", json={"email": "asha@example.com", "password": "longpassword"}).status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 200


def test_login_is_rate_limited(client):
    register(client)
    codes = [client.post("/api/v1/auth/login", json={"email": "asha@example.com", "password": "wrong-pass"}).status_code for _ in range(12)]
    assert codes[0] == 401 and codes[-1] == 429
    # Unknown emails get the same answer as wrong passwords.
    auth_limiter._hits.clear()  # test clients all share one address
    other = TestClient(app)
    assert other.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": "whatever1"}).json()["detail"] == "Incorrect email or password"


def test_delete_account_removes_everything_and_only_that_student(client):
    me = register(client, "leaver@example.com")
    uid = uuid.UUID(me["id"])
    h = csrf(client)
    planner = client.post("/api/v1/planners", json={"title": "P", "start_date": str(date.today()), "end_date": str(date.today())}, headers=h).json()
    subject = client.post(f"/api/v1/planners/{planner['id']}/subjects", json={"name": "S"}, headers=h).json()
    client.post(f"/api/v1/subjects/{subject['id']}/topics", json={"title": "T"}, headers=h)
    client.post("/api/v1/tasks", json={"planner_id": planner["id"], "title": "Task", "scheduled_date": str(date.today())}, headers=h)
    client.post("/api/v1/notes", json={"title": "N"}, headers=h)
    client.post("/api/v1/mistakes", json={"question": "Q"}, headers=h)
    client.post("/api/v1/feedback", json={"message": "Love it", "kind": "idea"}, headers=h)

    stayer = TestClient(app)
    register(stayer, "stayer@example.com")
    stayer.post("/api/v1/notes", json={"title": "Mine"}, headers=csrf(stayer))

    assert client.request("DELETE", "/api/v1/account", json={"password": "wrong-pass"}, headers=h).status_code == 403
    assert client.request("DELETE", "/api/v1/account", json={"password": "longpassword"}).status_code == 403  # CSRF
    assert client.request("DELETE", "/api/v1/account", json={"password": "longpassword"}, headers=h).status_code == 204

    db = TestSession()
    assert db.get(User, uid) is None
    for model, col in ((Planner, Planner.user_id), (Note, Note.user_id), (Mistake, Mistake.user_id), (Profile, Profile.user_id)):
        assert db.scalar(select(func.count()).select_from(model).where(col == uid)) == 0
    for model in (Subject, Topic, StudyTask):
        assert db.scalar(select(func.count()).select_from(model)) == 0
    feedback = db.scalars(select(Feedback)).all()
    assert len(feedback) == 1 and feedback[0].user_id is None  # kept, anonymised
    db.close()

    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": "leaver@example.com", "password": "longpassword"}).status_code == 401
    assert [n["title"] for n in stayer.get("/api/v1/notes").json()] == ["Mine"]


def test_production_refuses_unsafe_settings():
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        Settings(environment="production", secret_key=DEV_SECRET, cookie_secure=True,
                 frontend_origin="https://app.example.com", database_url="postgresql+psycopg://x").check_production_safety()
    with pytest.raises(RuntimeError, match="COOKIE_SECURE"):
        Settings(environment="production", secret_key="x" * 48, frontend_origin="https://app.example.com",
                 database_url="postgresql+psycopg://x").check_production_safety()
    Settings(environment="production", secret_key="x" * 48, cookie_secure=True, frontend_origin="https://app.example.com",
             database_url="postgresql+psycopg://x").check_production_safety()


def test_auth_config_never_reveals_invite_codes(client, monkeypatch):
    assert client.get("/api/v1/auth/config").json() == {"invite_required": False, "google_enabled": False}
    monkeypatch.setenv("BETA_INVITE_CODES", "secret-code-123")
    get_settings.cache_clear()
    r = client.get("/api/v1/auth/config")
    assert r.json()["invite_required"] is True and "secret-code-123" not in r.text
