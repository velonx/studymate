"""Task reminders: device registration, who gets pushed, and exactly-once delivery."""

from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.core.config import get_settings
from app.models import PushSubscription, StudyTask, User
from app.services.reminders import send_due_reminders, valid_endpoint
from tests.conftest import TestSession, csrf, register, vapid_pair

IST = ZoneInfo("Asia/Kolkata")
GOOD = "https://fcm.googleapis.com/fcm/send/abc123"
KEYS = {"p256dh": "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", "auth": "tBHItJI5svbpez7KI4CCXg"}


@pytest.fixture
def push_on(monkeypatch):
    private, public = vapid_pair()
    monkeypatch.setenv("VAPID_PRIVATE_KEY", private)
    monkeypatch.setenv("VAPID_PUBLIC_KEY", public)
    get_settings.cache_clear()


def subscribe(client, endpoint=GOOD):
    return client.post("/api/v1/notifications/subscribe", json={"endpoint": endpoint, "keys": KEYS}, headers=csrf(client))


def make_task(client, day: date, start: str | None, title="Revise OOP"):
    today = datetime.now(IST).date()
    p = client.post("/api/v1/planners", json={"title": "Plan", "start_date": str(today - timedelta(days=2)), "end_date": str(today + timedelta(days=30))}, headers=csrf(client)).json()
    r = client.post("/api/v1/tasks", json={"planner_id": p["id"], "title": title, "scheduled_date": str(day), "start_time": start, "duration_minutes": 45}, headers=csrf(client))
    assert r.status_code == 201, r.text
    return r.json()["id"]


class Recorder:
    def __init__(self, alive=True):
        self.sent, self.alive = [], alive

    def __call__(self, sub, payload):
        self.sent.append((sub.endpoint, payload))
        return self.alive


def run(sender, now):
    with TestSession() as db:
        return send_due_reminders(db, now=now, sender=sender)


def test_endpoints_must_be_real_push_services():
    assert valid_endpoint(GOOD)
    assert valid_endpoint("https://updates.push.services.mozilla.com/wpush/v2/x")
    assert not valid_endpoint("http://fcm.googleapis.com/x")
    assert not valid_endpoint("https://evil.example.com/x")
    assert not valid_endpoint("https://fcm.googleapis.com.evil.com/x")
    assert not valid_endpoint("https://169.254.169.254/latest")


def test_subscribe_needs_server_keys_and_a_real_endpoint(client, push_on, monkeypatch):
    register(client)
    cfg = client.get("/api/v1/notifications/config").json()
    assert cfg["enabled"] and cfg["public_key"].startswith("B")
    assert subscribe(client).status_code == 204
    assert subscribe(client).status_code == 204  # re-registering the same device is fine
    assert subscribe(client, "https://evil.example.com/x").status_code == 422
    monkeypatch.setenv("VAPID_PRIVATE_KEY", "")
    get_settings.cache_clear()
    assert client.get("/api/v1/notifications/config").json() == {"enabled": False, "public_key": None}
    assert subscribe(client).status_code == 503


def test_unsubscribe_only_removes_your_own_device(client, push_on):
    register(client)
    subscribe(client)
    client.post("/api/v1/auth/logout", headers=csrf(client))
    register(client, "other@example.com")
    client.post("/api/v1/notifications/unsubscribe", json={"endpoint": GOOD}, headers=csrf(client))
    with TestSession() as db:
        assert db.query(PushSubscription).count() == 1


def test_reminder_sent_once_inside_the_lead_window(client, push_on):
    register(client)
    subscribe(client)
    day = datetime.now(IST).date()
    make_task(client, day, "09:00")
    start = datetime.combine(day, time(9, 0), tzinfo=IST)

    rec = Recorder()
    assert run(rec, start - timedelta(minutes=30)) == 0  # default lead is 10 minutes
    assert run(rec, start - timedelta(minutes=9)) == 1
    assert "Revise OOP" in rec.sent[0][1]["title"] and rec.sent[0][1]["title"].startswith("Study in 9 min")
    assert run(rec, start - timedelta(minutes=8)) == 0  # never twice
    assert len(rec.sent) == 1


def test_rescheduling_reminds_again_and_completed_or_untimed_do_not(client, push_on):
    register(client)
    subscribe(client)
    day = datetime.now(IST).date()
    tid = make_task(client, day, "09:00")
    make_task(client, day, None, "No time set")
    done = make_task(client, day, "09:05", "Already done")
    client.patch(f"/api/v1/tasks/{done}", json={"status": "completed"}, headers=csrf(client))
    rec = Recorder()
    now = datetime.combine(day, time(9, 0), tzinfo=IST) - timedelta(minutes=5)
    assert run(rec, now) == 1 and rec.sent[0][1]["title"].endswith("Revise OOP")

    client.patch(f"/api/v1/tasks/{tid}", json={"start_time": "10:00"}, headers=csrf(client))
    assert run(rec, datetime.combine(day, time(10, 0), tzinfo=IST) - timedelta(minutes=2)) == 1


def test_missed_reminders_are_skipped_and_prefs_respected(client, push_on):
    register(client)
    subscribe(client)
    day = datetime.now(IST).date()
    make_task(client, day, "09:00")
    start = datetime.combine(day, time(9, 0), tzinfo=IST)
    assert run(Recorder(), start + timedelta(minutes=30)) == 0  # server was down; don't nag late

    r = client.patch("/api/v1/preferences", json={"reminder_lead_minutes": 30}, headers=csrf(client))
    assert r.json()["preferences"]["reminder_lead_minutes"] == 30
    assert run(Recorder(), start - timedelta(minutes=25)) == 1

    client.patch("/api/v1/preferences", json={"notifications_enabled": False}, headers=csrf(client))
    make_task(client, day, "09:10", "Second")
    assert run(Recorder(), start - timedelta(minutes=5)) == 0


def test_only_the_owner_is_notified_and_dead_devices_are_dropped(client, push_on):
    register(client, "a@example.com")
    subscribe(client, "https://fcm.googleapis.com/fcm/send/a")
    day = datetime.now(IST).date()
    make_task(client, day, "09:00")
    client.post("/api/v1/auth/logout", headers=csrf(client))
    register(client, "b@example.com")
    subscribe(client, "https://fcm.googleapis.com/fcm/send/b")

    rec = Recorder(alive=False)  # push service answers "gone"
    run(rec, datetime.combine(day, time(9, 0), tzinfo=IST) - timedelta(minutes=5))
    assert [e for e, _ in rec.sent] == ["https://fcm.googleapis.com/fcm/send/a"]
    with TestSession() as db:
        assert [s.endpoint for s in db.query(PushSubscription)] == ["https://fcm.googleapis.com/fcm/send/b"]


def test_timezone_is_the_students_not_the_servers(client, push_on):
    register(client)
    client.patch("/api/v1/profile", json={"timezone": "America/New_York"}, headers=csrf(client))
    subscribe(client)
    ny = ZoneInfo("America/New_York")
    day = datetime.now(ny).date()
    today = datetime.now(IST).date()
    p = client.post("/api/v1/planners", json={"title": "NY", "start_date": str(day - timedelta(days=1)), "end_date": str(day + timedelta(days=5))}, headers=csrf(client)).json()
    client.post("/api/v1/tasks", json={"planner_id": p["id"], "title": "Evening", "scheduled_date": str(day), "start_time": "20:00", "duration_minutes": 30}, headers=csrf(client))
    at = datetime.combine(day, time(20, 0), tzinfo=ny)
    assert run(Recorder(), at.astimezone(UTC) - timedelta(hours=3)) == 0
    assert run(Recorder(), at.astimezone(UTC) - timedelta(minutes=5)) == 1


def test_real_signing_and_deleting_account_removes_devices(client, push_on):
    from py_vapid import Vapid

    key = Vapid.from_string(get_settings().vapid_private_key)  # the key format we hand out must load
    assert key.public_key is not None
    register(client)
    subscribe(client)
    assert client.request("DELETE", "/api/v1/account", json={"password": "longpassword"}, headers=csrf(client)).status_code == 204
    with TestSession() as db:
        assert db.query(PushSubscription).count() == 0 and db.query(User).count() == 0
