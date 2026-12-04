"""Focus timer: the server's clock, limits, ownership and summaries."""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy.exc import IntegrityError

from app.models import StudySession, User
from app.services import focus as clock
from tests.conftest import TestSession, csrf, register

IST = ZoneInfo("Asia/Kolkata")


class Clock:
    def __init__(self):
        # Mid-morning IST today, so a test that runs over an hour never crosses midnight in the student's day.
        self.t = datetime.now(IST).replace(hour=10, minute=0, second=0, microsecond=0).astimezone(UTC)

    def __call__(self):
        return self.t

    def advance(self, **kw):
        self.t += timedelta(**kw)


@pytest.fixture
def tick(monkeypatch):
    c = Clock()
    monkeypatch.setattr(clock, "now", c)
    return c


def start(client, **body):
    return client.post("/api/v1/focus/sessions", json=body, headers=csrf(client))


def act(client, sid, what, **body):
    return client.post(f"/api/v1/focus/sessions/{sid}/{what}", json=body or None, headers=csrf(client))


def plan(client, title="Sem 5"):
    today = datetime.now(IST).date()
    p = client.post("/api/v1/planners", json={"title": title, "start_date": str(today - timedelta(days=3)), "end_date": str(today + timedelta(days=30))}, headers=csrf(client)).json()
    s = client.post(f"/api/v1/planners/{p['id']}/subjects", json={"name": "Operating Systems", "color": "#BFD8FF"}, headers=csrf(client)).json()
    t = client.post(f"/api/v1/subjects/{s['id']}/topics", json={"title": "Paging"}, headers=csrf(client)).json()
    task = client.post("/api/v1/tasks", json={"planner_id": p["id"], "subject_id": s["id"], "topic_id": t["id"], "title": "Revise paging", "scheduled_date": str(today), "duration_minutes": 45}, headers=csrf(client)).json()
    return p, s, t, task


def test_stopwatch_records_only_time_spent_running(client, tick):
    register(client)
    s = start(client, mode="stopwatch").json()
    assert s["status"] == "running" and client.get("/api/v1/focus/active").json()["id"] == s["id"]
    tick.advance(minutes=10)
    paused = act(client, s["id"], "pause").json()
    assert paused["status"] == "paused" and paused["base_seconds"] == 600 and paused["resumed_at"] is None
    tick.advance(minutes=30)  # a break: not counted
    resumed = act(client, s["id"], "resume").json()
    assert resumed["status"] == "running" and resumed["base_seconds"] == 600
    tick.advance(minutes=5, seconds=7)
    done = act(client, s["id"], "finish").json()
    assert done["saved"] is True and done["session"]["status"] == "finished" and done["session"]["base_seconds"] == 15 * 60 + 7
    assert client.get("/api/v1/focus/active").json() is None
    assert [x["base_seconds"] for x in client.get("/api/v1/focus/sessions").json()] == [907]


def test_one_active_session_per_student(client, tick):
    register(client)
    assert start(client).status_code == 201
    r = start(client)
    assert r.status_code == 409 and "already" in r.json()["detail"]
    # ...and the database itself refuses a second one, even if two requests raced past the check.
    with TestSession() as db:
        uid = db.query(User).one().id
        db.add(StudySession(user_id=uid, started_at=tick.t, status="running", mode="stopwatch"))
        with pytest.raises(IntegrityError):
            db.commit()


def test_countdown_needs_minutes_and_is_capped_when_forgotten(client, tick):
    register(client)
    assert start(client, mode="countdown").status_code == 422
    assert start(client, mode="countdown", planned_minutes=0).status_code == 422
    s = start(client, mode="countdown", planned_minutes=25).json()
    tick.advance(hours=3)  # forgot to stop it
    done = act(client, s["id"], "finish").json()
    assert done["session"]["base_seconds"] == 25 * 60 + clock.OVERRUN_SECONDS


def test_forgotten_stopwatch_is_capped(client, tick):
    register(client)
    s = start(client).json()
    tick.advance(hours=9)
    assert act(client, s["id"], "finish").json()["session"]["base_seconds"] == clock.MAX_STOPWATCH_SECONDS


def test_mis_taps_are_not_saved(client, tick):
    register(client)
    s = start(client).json()
    tick.advance(seconds=5)
    done = act(client, s["id"], "finish").json()
    assert done["saved"] is False
    assert client.get("/api/v1/focus/sessions").json() == [] and client.get("/api/v1/focus/active").json() is None


def test_task_link_fills_the_rest_and_can_complete_it(client, tick):
    register(client)
    p, s, t, task = plan(client)
    started = start(client, task_id=task["id"], mode="countdown", planned_minutes=45).json()
    assert (started["planner_id"], started["subject_id"], started["topic_id"], started["label"]) == (p["id"], s["id"], t["id"], "Revise paging")
    assert started["subject"] == "Operating Systems" and started["topic"] == "Paging" and started["task_title"] == "Revise paging"
    tick.advance(minutes=20)
    done = act(client, started["id"], "finish", complete_task=True).json()
    assert done["task_completed"] is True
    today = datetime.now(IST).date()
    tasks = client.get(f"/api/v1/tasks?start={today}&end={today}").json()
    assert tasks[0]["status"] == "completed"


def test_finishing_without_asking_leaves_the_task_alone(client, tick):
    register(client)
    _, _, _, task = plan(client)
    s = start(client, task_id=task["id"]).json()
    tick.advance(minutes=5)
    assert act(client, s["id"], "finish").json()["task_completed"] is False
    today = datetime.now(IST).date()
    assert client.get(f"/api/v1/tasks?start={today}&end={today}").json()[0]["status"] == "pending"


def test_topic_alone_finds_its_subject_and_planner(client, tick):
    register(client)
    p, s, t, _ = plan(client)
    started = start(client, topic_id=t["id"]).json()
    assert started["planner_id"] == p["id"] and started["subject_id"] == s["id"]


def test_mismatched_links_are_rejected(client, tick):
    register(client)
    p1, s1, t1, _ = plan(client, "Plan one")
    p2, *_ = plan(client, "Plan two")
    assert start(client, planner_id=p2["id"], topic_id=t1["id"]).status_code == 422


def test_cannot_focus_on_someone_elses_things(client, tick):
    register(client, "owner@example.com")
    p, s, t, task = plan(client)
    client.post("/api/v1/auth/logout", headers=csrf(client))
    register(client, "intruder@example.com")
    for body in ({"task_id": task["id"]}, {"planner_id": p["id"]}, {"subject_id": s["id"]}, {"topic_id": t["id"]}):
        assert start(client, **body).status_code == 404, body
    assert client.get("/api/v1/focus/active").json() is None


def test_state_changes_are_safe_to_repeat(client, tick):
    register(client)
    s = start(client).json()
    tick.advance(minutes=1)
    assert act(client, s["id"], "resume").json()["status"] == "running"  # resuming a running timer does nothing
    assert act(client, s["id"], "pause").json()["base_seconds"] == 60
    tick.advance(minutes=5)
    assert act(client, s["id"], "pause").json()["base_seconds"] == 60  # a second pause adds nothing
    act(client, s["id"], "finish")
    assert act(client, s["id"], "finish").status_code == 409
    assert act(client, s["id"], "pause").status_code == 409


def test_discard_and_delete(client, tick):
    register(client)
    s = start(client).json()
    assert client.delete(f"/api/v1/focus/sessions/{s['id']}", headers=csrf(client)).status_code == 204
    assert client.get("/api/v1/focus/active").json() is None
    s2 = start(client).json()
    tick.advance(minutes=3)
    act(client, s2["id"], "finish")
    assert len(client.get("/api/v1/focus/sessions").json()) == 1
    assert client.delete(f"/api/v1/focus/sessions/{s2['id']}", headers=csrf(client)).status_code == 204
    assert client.get("/api/v1/focus/sessions").json() == []


def test_summary_totals_by_day_and_subject(client, tick):
    register(client)
    _, _, _, task = plan(client)
    for minutes, body in ((30, {"task_id": task["id"]}), (20, {}), (10, {"task_id": task["id"]})):
        s = start(client, **body).json()
        tick.advance(minutes=minutes)
        act(client, s["id"], "finish")
        tick.advance(minutes=1)
    r = client.get("/api/v1/focus/summary?days=7").json()
    assert r["today_seconds"] == 3600 and r["range_seconds"] == 3600 and r["sessions"] == 3 and r["longest_seconds"] == 1800
    assert len(r["by_day"]) == 7 and r["by_day"][-1]["date"] == r["today"] and r["by_day"][-1]["seconds"] == 3600
    assert [(x["name"], x["seconds"]) for x in r["by_subject"]] == [("Operating Systems", 2400), ("No subject", 1200)]
    assert r["streak_days"] == 1
    assert client.get("/api/v1/focus/summary?days=0").status_code == 422 and client.get("/api/v1/focus/summary?days=500").status_code == 422


def test_other_students_sessions_never_appear(client, tick):
    register(client, "a@example.com")
    s = start(client).json()
    tick.advance(minutes=10)
    act(client, s["id"], "finish")
    client.post("/api/v1/auth/logout", headers=csrf(client))
    register(client, "b@example.com")
    assert client.get("/api/v1/focus/sessions").json() == [] and client.get("/api/v1/focus/summary").json()["range_seconds"] == 0
    assert act(client, s["id"], "pause").status_code == 404 and client.delete(f"/api/v1/focus/sessions/{s['id']}", headers=csrf(client)).status_code == 404


def test_export_includes_sessions_and_deleting_the_account_removes_them(client, tick):
    register(client)
    s = start(client, label="Maths").json()
    tick.advance(minutes=12)
    act(client, s["id"], "finish")
    exported = client.get("/api/v1/account/export").json()
    assert [(f["seconds"], f["label"]) for f in exported["focus_sessions"]] == [(720, "Maths")]
    assert client.request("DELETE", "/api/v1/account", json={"password": "longpassword"}, headers=csrf(client)).status_code == 204
    with TestSession() as db:
        assert db.query(StudySession).count() == 0
