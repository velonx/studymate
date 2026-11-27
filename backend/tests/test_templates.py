"""Students make, share and reuse their own planner templates."""

import json
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import csrf, register

TODAY = datetime.now(ZoneInfo("Asia/Kolkata")).date()
MONDAY = TODAY + timedelta(days=(7 - TODAY.weekday()) % 7)


def make_own_planner(client) -> str:
    """A small hand-made plan, the way a student would build one."""
    h = csrf(client)
    p = client.post("/api/v1/planners", json={"title": "My GATE plan", "planner_type": "exam", "start_date": str(MONDAY),
                                             "end_date": str(MONDAY + timedelta(days=20)), "study_rules": "Sleep first\nRevise Sundays",
                                             "weekly_hours_target": 9}, headers=h).json()
    s = client.post(f"/api/v1/planners/{p['id']}/subjects", json={"name": "Algorithms", "color": "#A8D8FF"}, headers=h).json()
    c = client.post(f"/api/v1/subjects/{s['id']}/chapters", json={"title": "Graphs"}, headers=h).json()
    t = client.post(f"/api/v1/subjects/{s['id']}/topics", json={"title": "Dijkstra", "chapter_id": c["id"]}, headers=h).json()
    task = client.post("/api/v1/tasks", json={"planner_id": p["id"], "topic_id": t["id"], "title": "Study Dijkstra",
                                              "scheduled_date": str(MONDAY + timedelta(days=9)), "start_time": "18:00", "duration_minutes": 60}, headers=h).json()
    client.patch(f"/api/v1/tasks/{task['id']}/complete", json={"completed": True}, headers=h)  # progress must not leak into the template
    client.put(f"/api/v1/planners/{p['id']}/weeks/2", json={"title": "Graphs week", "goal": "Shortest paths"}, headers=h)
    return p["id"]


def test_save_planner_as_template_and_reuse_it(client):
    register(client)
    h = csrf(client)
    pid = make_own_planner(client)
    card = client.post(f"/api/v1/planners/{pid}/save-as-template", json={"title": "GATE 3-week sprint", "description": "Mine"}, headers=h).json()
    assert (card["source"], card["weeks"], card["tasks"], card["topics"], card["has_routine"]) == ("mine", 3, 1, 1, False)

    # Apply from a later Monday: same structure, dates shifted, nothing ticked.
    later = MONDAY + timedelta(days=28)
    new_id = client.post(f"/api/v1/my-templates/{card['id']}/apply", json={"start_date": str(later)}, headers=h).json()["planner_id"]
    planner = client.get(f"/api/v1/planners/{new_id}").json()
    assert (planner["title"], planner["start_date"], planner["study_rules"], planner["weekly_hours_target"]) == ("GATE 3-week sprint", str(later), "Sleep first\nRevise Sundays", 9)
    subject = planner["subjects"][0]
    assert subject["chapters"][0]["title"] == "Graphs" and subject["topics"][0]["chapter_id"] == subject["chapters"][0]["id"]
    assert planner["weeks"] == [{"week_number": 2, "title": "Graphs week", "goal": "Shortest paths"}]
    task = client.get(f"/api/v1/planners/{new_id}/tasks").json()[0]
    assert (task["scheduled_date"], task["start_time"], task["topic"], task["subject"], task["status"]) == (str(later + timedelta(days=9)), "18:00:00", "Dijkstra", "Algorithms", "pending")

    r = client.patch(f"/api/v1/my-templates/{card['id']}", json={"title": "GATE sprint v2"}, headers=h)
    assert r.json()["title"] == "GATE sprint v2"
    assert client.delete(f"/api/v1/my-templates/{card['id']}", headers=h).status_code == 204
    assert [t for t in client.get("/api/v1/planner-templates").json() if t["source"] == "mine"] == []


def test_share_template_file_with_a_classmate(client):
    register(client, "maker@example.com")
    pid = make_own_planner(client)
    card = client.post(f"/api/v1/planners/{pid}/save-as-template", json={"title": "Shared plan"}, headers=csrf(client)).json()
    r = client.get(f"/api/v1/my-templates/{card['id']}")
    assert "attachment" in r.headers["content-disposition"] and r.json()["format"] == "studymate-template"
    file = r.content

    friend = TestClient(app)
    register(friend, "friend@example.com")
    fh = csrf(friend)
    imported = friend.post("/api/v1/my-templates/import", content=file, headers=fh).json()
    assert imported["title"] == "Shared plan" and imported["source"] == "mine"
    new_id = friend.post(f"/api/v1/my-templates/{imported['id']}/apply", json={"start_date": str(TODAY)}, headers=fh).json()["planner_id"]
    assert friend.get(f"/api/v1/planners/{new_id}").json()["subjects"][0]["name"] == "Algorithms"
    # The friend's copy is theirs: the maker's template is untouched and private.
    assert friend.get(f"/api/v1/my-templates/{card['id']}").status_code == 404


def test_bad_template_files_are_rejected(client):
    register(client)
    h = csrf(client)
    assert client.post("/api/v1/my-templates/import", content=b"not json", headers=h).status_code == 422
    broken = {"format": "studymate-template", "version": 1, "title": "X", "weeks": 1, "subjects": [],
              "tasks": [{"week": 1, "day": 0, "title": "T", "subject_key": "nope"}]}
    r = client.post("/api/v1/my-templates/import", content=json.dumps(broken), headers=h)
    assert r.status_code == 422 and "unknown subject" in r.json()["detail"]
    too_long = {**broken, "tasks": [{"week": 3, "day": 0, "title": "T"}]}
    assert client.post("/api/v1/my-templates/import", content=json.dumps(too_long), headers=h).status_code == 422


def test_generated_plans_get_a_roadmap_and_rules(client):
    register(client)
    h = csrf(client)
    body = {
        "title": "OS exam", "start_date": str(TODAY), "end_date": str(TODAY + timedelta(days=20)), "exam_date": str(TODAY + timedelta(days=20)),
        "daily_minutes": 120, "study_days": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], "revision_days": 2,
        "subjects": [{"name": "OS", "chapters": [{"title": "Unit 1", "topics": [{"title": "Paging", "estimated_minutes": 240}, {"title": "Deadlocks", "estimated_minutes": 240}]}]}],
    }
    proposal = client.post("/api/v1/plan-proposals", json=body, headers=h).json()
    pid = client.post(f"/api/v1/plan-proposals/{proposal['id']}/approve", headers=h).json()["planner_id"]
    planner = client.get(f"/api/v1/planners/{pid}").json()
    assert planner["weeks"][0]["title"] == "OS" and "Paging" in planner["weeks"][0]["goal"]
    assert "Start revising before the exam" in planner["weeks"][-1]["goal"]  # revision days share the last week
    assert "Study about 2h 00m" in planner["study_rules"] and planner["weekly_hours_target"] == 14
