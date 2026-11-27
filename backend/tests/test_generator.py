from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from app.main import app
from app.services import syllabus
from app.services.ai_client import AIUnavailable
from tests.conftest import csrf, register

# Students default to Asia/Kolkata, and plans never schedule before the student's today.
TODAY = datetime.now(ZoneInfo("Asia/Kolkata")).date()
ALL_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
SYLLABUS = """Unit 1: Processes - process states, CPU scheduling
Unit 2: Memory
- Paging
- Segmentation"""


def plan_body(**overrides) -> dict:
    return {
        "title": "OS exam",
        "start_date": str(TODAY),
        "end_date": str(TODAY + timedelta(days=20)),
        "exam_date": str(TODAY + timedelta(days=20)),
        "daily_minutes": 120,
        "study_days": ALL_DAYS,
        "revision_days": 2,
        "subjects": [
            {"name": "OS", "priority": "high", "chapters": [
                {"title": "Unit 1", "topics": [{"title": "Process states", "estimated_minutes": 90}, {"title": "CPU scheduling"}]},
                {"title": None, "topics": [{"title": "Paging"}]},
            ]},
            {"name": "DBMS", "chapters": [{"title": None, "topics": [{"title": "SQL", "estimated_minutes": 120}]}]},
        ],
        **overrides,
    }


def test_syllabus_rules_parser(client):
    register(client)
    r = client.post("/api/v1/ai/syllabus/parse", json={"subject": "OS", "text": SYLLABUS}, headers=csrf(client))
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["source"] == "rules"
    assert [(c["title"], [t["title"] for t in c["topics"]]) for c in data["chapters"]] == [
        ("Unit 1: Processes", ["Process states", "CPU scheduling"]),
        ("Unit 2: Memory", ["Paging", "Segmentation"]),
    ]


def test_ai_topics_not_in_the_text_are_dropped(client, monkeypatch):
    register(client)
    monkeypatch.setattr(syllabus, "ai_enabled", lambda: True)
    monkeypatch.setattr(syllabus, "chat_json", lambda system, user: {"chapters": [
        {"title": "Unit 2: Memory", "topics": [{"title": "Paging", "estimated_minutes": 45}, {"title": "Quantum computing basics", "estimated_minutes": 60}]},
    ]})
    data = client.post("/api/v1/ai/syllabus/parse", json={"subject": "OS", "text": SYLLABUS}, headers=csrf(client)).json()
    assert data["source"] == "ai"
    assert [t["title"] for t in data["chapters"][0]["topics"]] == ["Paging"]
    assert "Quantum computing basics" in data["warnings"][0]

    def broken(system, user):
        raise AIUnavailable("down")

    monkeypatch.setattr(syllabus, "chat_json", broken)
    data = client.post("/api/v1/ai/syllabus/parse", json={"subject": "OS", "text": SYLLABUS}, headers=csrf(client)).json()
    assert data["source"] == "rules" and len(data["chapters"]) == 2 and data["warnings"]


def test_proposal_preview_then_approve(client):
    register(client)
    r = client.post("/api/v1/plan-proposals", json=plan_body(), headers=csrf(client))
    assert r.status_code == 201, r.text
    proposal = r.json()
    assert proposal["can_approve"] and proposal["status"] == "pending"
    tasks = proposal["result"]["tasks"]
    exam = str(TODAY + timedelta(days=20))
    assert all(str(TODAY) <= t["scheduled_date"] < exam for t in tasks)
    assert tasks[-1]["kind"] == "mock"
    per_day: dict[str, int] = {}
    for t in tasks:
        per_day[t["scheduled_date"]] = per_day.get(t["scheduled_date"], 0) + t["duration_minutes"]
    assert max(per_day.values()) <= 120

    # Previewing creates nothing.
    assert client.get("/api/v1/planners").json() == []

    r = client.post(f"/api/v1/plan-proposals/{proposal['id']}/approve", headers=csrf(client))
    assert r.status_code == 200, r.text
    planner = client.get(f"/api/v1/planners/{r.json()['planner_id']}").json()
    os_subject = planner["subjects"][0]
    assert [c["title"] for c in os_subject["chapters"]] == ["Unit 1"]
    assert [t["title"] for t in os_subject["topics"]] == ["Process states", "CPU scheduling", "Paging"]
    assert planner["tasks_total"] == len(tasks)

    assert client.post(f"/api/v1/plan-proposals/{proposal['id']}/approve", headers=csrf(client)).status_code == 409
    assert len(client.get("/api/v1/planners").json()) == 1


def test_invalid_plan_cannot_be_approved(client):
    register(client)
    # A rest-day-only range: nothing can be scheduled.
    weekday = ALL_DAYS[TODAY.weekday()]
    body = plan_body(end_date=str(TODAY), exam_date=None, study_days=[d for d in ALL_DAYS if d != weekday])
    proposal = client.post("/api/v1/plan-proposals", json=body, headers=csrf(client)).json()
    assert not proposal["can_approve"]
    assert any(i["level"] == "error" for i in proposal["result"]["issues"])
    assert client.post(f"/api/v1/plan-proposals/{proposal['id']}/approve", headers=csrf(client)).status_code == 409

    bad = client.post("/api/v1/plan-proposals", json=plan_body(end_date=str(TODAY - timedelta(days=1))), headers=csrf(client))
    assert bad.status_code == 422


def test_proposals_are_private(client):
    register(client, "owner@example.com")
    pid = client.post("/api/v1/plan-proposals", json=plan_body(), headers=csrf(client)).json()["id"]
    other = TestClient(app)
    register(other, "intruder@example.com")
    assert other.get(f"/api/v1/plan-proposals/{pid}").status_code == 404
    assert other.post(f"/api/v1/plan-proposals/{pid}/approve", headers=csrf(other)).status_code == 404
    assert other.post(f"/api/v1/plan-proposals/{pid}/discard", headers=csrf(other)).status_code == 404
    assert client.post(f"/api/v1/plan-proposals/{pid}/approve").status_code == 403  # CSRF

    assert client.post(f"/api/v1/plan-proposals/{pid}/discard", headers=csrf(client)).status_code == 204
    assert client.post(f"/api/v1/plan-proposals/{pid}/approve", headers=csrf(client)).status_code == 409
