from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import csrf, register

TODAY = datetime.now(ZoneInfo("Asia/Kolkata")).date()  # students default to this timezone
MONDAY = TODAY - timedelta(days=TODAY.weekday())


def setup_planner(client: TestClient) -> dict:
    h = csrf(client)
    planner = client.post("/api/v1/planners", json={"title": "Sem 5", "start_date": str(MONDAY - timedelta(days=7)), "end_date": str(MONDAY + timedelta(days=30))}, headers=h).json()
    subject = client.post(f"/api/v1/planners/{planner['id']}/subjects", json={"name": "DBMS"}, headers=h).json()
    topic = client.post(f"/api/v1/subjects/{subject['id']}/topics", json={"title": "Normalization"}, headers=h).json()
    return {"planner": planner, "subject": subject, "topic": topic}


def test_notes_crud_search_and_links(client):
    register(client)
    ids = setup_planner(client)
    h = csrf(client)
    r = client.post("/api/v1/notes", json={"title": "3NF rules", "content": "Every non-key attribute depends on the key", "topic_id": ids["topic"]["id"]}, headers=h)
    assert r.status_code == 201, r.text
    note = r.json()
    # A topic fills in its subject and planner.
    assert (note["subject"], note["topic"], note["planner_id"]) == ("DBMS", "Normalization", ids["planner"]["id"])

    client.post("/api/v1/notes", json={"title": "Week 1 reflection", "kind": "reflection", "content": "Too much scrolling"}, headers=h)
    assert [n["title"] for n in client.get("/api/v1/notes?q=non-key").json()] == ["3NF rules"]
    assert [n["title"] for n in client.get("/api/v1/notes?kind=reflection").json()] == ["Week 1 reflection"]
    assert client.get("/api/v1/notes?q=100%25").json() == []  # LIKE wildcards are escaped

    r = client.patch(f"/api/v1/notes/{note['id']}", json={"pinned": True, "planner_id": None, "subject_id": None, "topic_id": None}, headers=h)
    assert r.json()["pinned"] and r.json()["subject"] is None
    assert client.get("/api/v1/notes").json()[0]["title"] == "3NF rules"  # pinned first
    assert client.delete(f"/api/v1/notes/{note['id']}", headers=h).status_code == 204


def test_mistake_review_cycle_and_subject_delete_keeps_mistakes(client):
    register(client)
    ids = setup_planner(client)
    h = csrf(client)
    m = client.post("/api/v1/mistakes", json={"question": "Is BCNF stricter than 3NF?", "my_answer": "No", "correct_explanation": "Yes, BCNF is stricter.", "subject_id": ids["subject"]["id"], "source": "Quiz 2"}, headers=h).json()
    assert m["review_status"] == "new"

    statuses = []
    for right in (True, False, True, True):
        statuses.append(client.post(f"/api/v1/mistakes/{m['id']}/review", json={"got_it_right": right}, headers=h).json()["review_status"])
    assert statuses == ["reviewing", "reviewing", "mastered", "mastered"]
    assert [x["id"] for x in client.get("/api/v1/mistakes?status=mastered").json()] == [m["id"]]

    client.delete(f"/api/v1/subjects/{ids['subject']['id']}", headers=h)
    kept = client.get("/api/v1/mistakes").json()[0]
    assert kept["question"] == "Is BCNF stricter than 3NF?" and kept["subject_id"] is None


def test_weekly_review(client):
    register(client)
    ids = setup_planner(client)
    h = csrf(client)
    pid = ids["planner"]["id"]
    t1 = client.post("/api/v1/tasks", json={"planner_id": pid, "topic_id": ids["topic"]["id"], "title": "Study 3NF", "scheduled_date": str(MONDAY), "duration_minutes": 60}, headers=h).json()
    client.post("/api/v1/tasks", json={"planner_id": pid, "title": "Practice", "scheduled_date": str(MONDAY), "duration_minutes": 30}, headers=h)
    client.patch(f"/api/v1/tasks/{t1['id']}", json={"status": "completed"}, headers=h)

    page = client.get(f"/api/v1/weekly-reviews/week?planner_id={pid}").json()
    s = page["summary"]
    assert (s["week_start"], s["week_number"]) == (str(MONDAY), 2)
    assert (s["planned_minutes"], s["completed_minutes"], s["tasks_completed"]) == (90, 60, 1)
    assert [t["title"] for t in s["studied_topics"]] == ["Normalization"] and page["review"] is None

    body = {"planner_id": pid, "week_start": str(MONDAY + timedelta(days=2)), "weak_topic_ids": [ids["topic"]["id"]], "went_well": "Kept to the timetable", "rating": 4}
    saved = client.put("/api/v1/weekly-reviews", json=body, headers=h).json()
    assert saved["week_start"] == str(MONDAY)  # normalized to Monday
    assert [t["title"] for t in saved["weak_topics"]] == ["Normalization"] and saved["completed_minutes"] == 60
    client.put("/api/v1/weekly-reviews", json={**body, "rating": 5}, headers=h)
    reviews = client.get(f"/api/v1/weekly-reviews?planner_id={pid}").json()
    assert len(reviews) == 1 and reviews[0]["rating"] == 5  # upsert, not a duplicate

    assert client.put("/api/v1/weekly-reviews", json={**body, "week_start": str(MONDAY + timedelta(days=7))}, headers=h).status_code == 422
    other_planner = client.post("/api/v1/planners", json={"title": "Other", "start_date": str(TODAY), "end_date": str(TODAY)}, headers=h).json()
    other_topic = client.post(f"/api/v1/subjects/{client.post(f'/api/v1/planners/{other_planner['id']}/subjects', json={'name': 'X'}, headers=h).json()['id']}/topics", json={"title": "Y"}, headers=h).json()
    assert client.put("/api/v1/weekly-reviews", json={**body, "weak_topic_ids": [other_topic["id"]]}, headers=h).status_code == 422


def test_analytics_reflect_completed_tasks(client):
    register(client)
    ids = setup_planner(client)
    h = csrf(client)
    pid = ids["planner"]["id"]
    task = client.post("/api/v1/tasks", json={"planner_id": pid, "topic_id": ids["topic"]["id"], "title": "Study", "scheduled_date": str(TODAY), "duration_minutes": 45}, headers=h).json()
    client.post("/api/v1/tasks", json={"planner_id": pid, "title": "Old", "scheduled_date": str(MONDAY - timedelta(days=3)), "duration_minutes": 30}, headers=h)
    client.patch(f"/api/v1/tasks/{task['id']}/complete", json={"completed": True}, headers=h)
    client.post("/api/v1/mistakes", json={"question": "Q", "subject_id": ids["subject"]["id"]}, headers=h)

    o = client.get("/api/v1/analytics/overview?days=14").json()
    assert len(o["days"]) == 14 and o["days"][-1] == {"date": str(TODAY), "minutes": 45, "tasks": 1}
    assert (o["total_minutes"], o["tasks_due"], o["missed_tasks"], o["completion_rate"]) == (45, 2, 1, 50)
    assert (o["streak_days"], o["open_mistakes"], o["active_days"]) == (1, 1, 1)
    assert o["weekday_minutes"][TODAY.weekday()] == 45

    subjects = client.get("/api/v1/analytics/subjects").json()
    assert subjects[0]["name"] == "DBMS"
    assert (subjects[0]["completed_minutes"], subjects[0]["tasks_done"], subjects[0]["open_mistakes"]) == (45, 1, 1)


def test_learning_data_is_private(client):
    register(client, "owner@example.com")
    ids = setup_planner(client)
    h = csrf(client)
    note = client.post("/api/v1/notes", json={"title": "Mine"}, headers=h).json()
    mistake = client.post("/api/v1/mistakes", json={"question": "Mine"}, headers=h).json()

    other = TestClient(app)
    register(other, "intruder@example.com")
    oh = csrf(other)
    assert other.get("/api/v1/notes").json() == [] and other.get("/api/v1/mistakes").json() == []
    assert other.patch(f"/api/v1/notes/{note['id']}", json={"title": "x"}, headers=oh).status_code == 404
    assert other.delete(f"/api/v1/notes/{note['id']}", headers=oh).status_code == 404
    assert other.post(f"/api/v1/mistakes/{mistake['id']}/review", json={"got_it_right": True}, headers=oh).status_code == 404
    assert other.delete(f"/api/v1/mistakes/{mistake['id']}", headers=oh).status_code == 404
    # Can't attach their own note to someone else's topic, or read their weekly data.
    assert other.post("/api/v1/notes", json={"title": "x", "topic_id": ids["topic"]["id"]}, headers=oh).status_code == 404
    assert other.get(f"/api/v1/weekly-reviews/week?planner_id={ids['planner']['id']}").status_code == 404
    assert other.get("/api/v1/analytics/subjects").json() == []
    assert other.get("/api/v1/analytics/overview").json()["total_minutes"] == 0
    assert client.post("/api/v1/notes", json={"title": "no csrf"}).status_code == 403
