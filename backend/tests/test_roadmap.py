"""The features carried over from the MPSeDC HTML planner."""

import json
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import csrf, register

TODAY = datetime.now(ZoneInfo("Asia/Kolkata")).date()
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def apply_template(client, start: date, **extra) -> dict:
    r = client.post("/api/v1/planner-templates/starter/mpsedc-12-week/apply", json={"start_date": str(start), **extra}, headers=csrf(client))
    assert r.status_code == 201, r.text
    return r.json()


def test_mpsedc_template_builds_the_full_plan(client):
    register(client)
    templates = client.get("/api/v1/planner-templates").json()
    starter = next(t for t in templates if t["id"] == "mpsedc-12-week")
    assert starter["source"] == "starter" and starter["weeks"] == 12 and starter["tasks"] == 72 and starter["has_routine"]

    wednesday = TODAY + timedelta(days=(2 - TODAY.weekday()) % 7)
    result = apply_template(client, wednesday)
    assert result["routine_added"] is True
    planner = client.get(f"/api/v1/planners/{result['planner_id']}").json()

    start = date.fromisoformat(planner["start_date"])
    assert start.weekday() == 0 and start >= wednesday  # snapped to the next Monday
    assert (date.fromisoformat(planner["end_date"]) - start).days == 83
    assert [s["name"] for s in planner["subjects"]] == ["Java", ".NET", "PHP", "Quality Assurance", "Software Engineering", "Emerging Technologies"]
    assert sum(len(s["topics"]) for s in planner["subjects"]) == 70
    assert [w["title"] for w in planner["weeks"]][:2] == ["Foundations", "Programming fundamentals"]
    assert planner["weeks"][11]["goal"].startswith("Identify remaining gaps")
    assert "revise after 1, 3 and 7 days" in planner["study_rules"] and planner["weekly_hours_target"] == 12

    tasks = client.get(f"/api/v1/planners/{planner['id']}/tasks").json()
    assert len(tasks) == 72
    first = tasks[0]
    assert (first["title"], first["subject"], first["scheduled_date"]) == ("JVM, JRE, JDK; Java features; program structure.", "Java", str(start))
    weekend = [t for t in tasks if date.fromisoformat(t["scheduled_date"]).weekday() == 6]
    assert len(weekend) == 12 and weekend[0]["title"].startswith("Review & test:")
    assert next(t for t in tasks if "SDLC overview" in t["title"])["title"].startswith("QA + Software Engineering:")

    routine = client.get("/api/v1/routine").json()
    assert len(routine) == 15 and routine[0]["title"] == "Morning recall"
    # A second planner from the template doesn't duplicate the routine.
    assert apply_template(client, wednesday)["routine_added"] is False
    assert len(client.get("/api/v1/routine").json()) == 15


def test_week_goals_reset_progress_and_review_fields(client):
    register(client)
    h = csrf(client)
    pid = apply_template(client, TODAY, include_routine=False)["planner_id"]
    planner = client.get(f"/api/v1/planners/{pid}").json()

    r = client.put(f"/api/v1/planners/{pid}/weeks/3", json={"title": "OOP week", "goal": "Finish OOP in all three languages"}, headers=h)
    assert r.json()["title"] == "OOP week"
    assert client.get(f"/api/v1/planners/{pid}").json()["weeks"][2]["goal"] == "Finish OOP in all three languages"
    assert client.put(f"/api/v1/planners/{pid}/weeks/13", json={"title": "x"}, headers=h).status_code == 422

    tasks = client.get(f"/api/v1/planners/{pid}/tasks").json()
    for t in tasks[:3]:
        client.patch(f"/api/v1/tasks/{t['id']}/complete", json={"completed": True}, headers=h)
    topic = planner["subjects"][0]["topics"][0]
    client.patch(f"/api/v1/topics/{topic['id']}", json={"status": "completed"}, headers=h)

    r = client.post(f"/api/v1/planners/{pid}/reset-progress", json={}, headers=h).json()
    assert r == {"tasks_reset": 3, "topics_reset": 1}
    after = client.get(f"/api/v1/planners/{pid}").json()
    assert (after["tasks_done"], after["topics_done"], after["tasks_total"]) == (0, 0, 72)  # content kept

    client.patch(f"/api/v1/planners/{pid}", json={"study_rules": "Sleep 7h\nRevise daily", "weekly_hours_target": 15}, headers=h)
    review = client.put("/api/v1/weekly-reviews", headers=h, json={
        "planner_id": pid, "week_start": str(TODAY - timedelta(days=TODAY.weekday())),
        "confusing": "Difference between CTS and CLS", "actual_minutes": 600,
    }).json()
    assert (review["confusing"], review["actual_minutes"]) == ("Difference between CTS and CLS", 600)


def test_routine_crud_and_template(client):
    register(client)
    h = csrf(client)
    assert client.post("/api/v1/routine", json={"title": "Bad", "start_time": "08:00", "end_time": "07:00"}, headers=h).status_code == 422
    block = client.post("/api/v1/routine", json={"title": "Morning recall", "start_time": "07:00", "end_time": "07:45"}, headers=h).json()
    client.post("/api/v1/routine", json={"title": "Mock test", "day_type": "sunday", "details": "90 minutes"}, headers=h)
    assert client.post("/api/v1/routine/template", headers=h).status_code == 409  # never overwrites
    r = client.patch(f"/api/v1/routine/{block['id']}", json={"start_time": "06:30"}, headers=h)
    assert r.json()["start_time"] == "06:30:00"
    assert client.delete(f"/api/v1/routine/{block['id']}", headers=h).status_code == 204
    assert [b["title"] for b in client.get("/api/v1/routine").json()] == ["Mock test"]


def test_dashboard_shows_week_focus_routine_and_rules(client):
    register(client)
    h = csrf(client)
    monday = TODAY - timedelta(days=TODAY.weekday())
    pid = apply_template(client, monday)["planner_id"]
    client.patch(f"/api/v1/planners/{pid}", json={"weekly_hours_target": 10}, headers=h)
    d = client.get("/api/v1/dashboard/summary").json()
    assert [f["date"] for f in d["week_focus"]] == [str(monday + timedelta(days=i)) for i in range(7)]
    assert [s["name"] for s in d["week_focus"][0]["subjects"]] == ["Java"] and d["week_focus"][0]["tasks_total"] == 1
    assert d["week_target_minutes"] == 600
    assert d["study_rules"][0].startswith("On office days")
    day_type = "saturday" if TODAY.weekday() == 5 else "sunday" if TODAY.weekday() == 6 else "weekday"
    assert d["routine_today"][0]["title"] == {"weekday": "Morning recall", "saturday": "Weakest subject", "sunday": "Timed mock / sectional test"}[day_type]


def test_export_import_carries_roadmap_rules_and_routine(client):
    register(client, "first@example.com")
    pid = apply_template(client, TODAY)["planner_id"]
    client.put(f"/api/v1/planners/{pid}/weeks/1", json={"title": "My week one", "goal": "Settle in"}, headers=csrf(client))
    export = client.get("/api/v1/account/export").json()
    assert len(export["routine"]) == 15 and export["planners"][0]["weeks"][0]["title"] == "My week one"

    other = TestClient(app)
    register(other, "second@example.com")
    done = other.post("/api/v1/account/import?dry_run=false", content=json.dumps(export), headers=csrf(other)).json()
    assert done["counts"]["routine_blocks"] == 15 and done["counts"]["tasks"] == 72
    imported = other.get(f"/api/v1/planners/{other.get('/api/v1/planners').json()[0]['id']}").json()
    assert imported["weeks"][0]["goal"] == "Settle in" and imported["study_rules"].startswith("On office days")
    # Importing again keeps the existing routine instead of doubling it.
    again = other.post("/api/v1/account/import?dry_run=false", content=json.dumps(export), headers=csrf(other)).json()
    assert again["counts"]["routine_blocks"] == 0 and any("routine" in w for w in again["warnings"])
    assert len(other.get("/api/v1/routine").json()) == 15
