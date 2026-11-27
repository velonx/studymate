import uuid
from datetime import date

from fastapi.testclient import TestClient

from app.main import app
from app.models import Planner, StudyTask
from tests.conftest import TestSession, csrf, register


def test_register_login_me(client):
    me = register(client)
    assert me["profile"]["onboarding_completed"] is False
    assert client.get("/api/v1/auth/me").json()["email"] == "asha@example.com"

    assert client.post("/api/v1/auth/logout").status_code == 403  # CSRF required
    client.post("/api/v1/auth/logout", headers=csrf(client))
    client.cookies.clear()
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": "asha@example.com", "password": "wrong-pass"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": "ASHA@example.com", "password": "longpassword"}).status_code == 200


def test_duplicate_email_rejected(client):
    register(client)
    r = client.post("/api/v1/auth/register", json={"full_name": "Asha", "email": "asha@example.com", "password": "longpassword", "accept_terms": True})
    assert r.status_code == 409


def test_profile_update_requires_csrf(client):
    register(client)
    assert client.patch("/api/v1/profile", json={"course": "BTech"}).status_code == 403
    r = client.patch("/api/v1/profile", json={"course": "BTech", "onboarding_completed": True}, headers=csrf(client))
    assert r.status_code == 200 and r.json()["profile"]["course"] == "BTech"
    r = client.patch("/api/v1/preferences", json={"weekly_holidays": ["Sunday"]}, headers=csrf(client))
    assert r.json()["preferences"]["weekly_holidays"] == ["Sunday"]


def test_student_cannot_complete_another_students_task(client):
    owner = register(client, "owner@example.com")
    db = TestSession()
    planner = Planner(user_id=uuid.UUID(owner["id"]), title="Mine", start_date=date.today(), end_date=date.today())
    db.add(planner)
    db.flush()
    task = StudyTask(planner_id=planner.id, title="Read", scheduled_date=date.today())
    db.add(task)
    db.commit()

    other = TestClient(app)
    register(other, "intruder@example.com")
    r = other.patch(f"/api/v1/tasks/{task.id}/complete", json={"completed": True}, headers=csrf(other))
    assert r.status_code == 404

    r = client.patch(f"/api/v1/tasks/{task.id}/complete", json={"completed": True}, headers=csrf(client))
    assert r.status_code == 204
    summary = client.get("/api/v1/dashboard/summary").json()
    assert summary["today_completion"] == 100 and summary["streak_days"] == 1
