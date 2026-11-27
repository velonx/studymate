from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import csrf, register

TODAY = date.today()


def make_planner(client: TestClient, **overrides) -> dict:
    body = {
        "title": "Semester 5",
        "planner_type": "semester",
        "start_date": str(TODAY),
        "end_date": str(TODAY + timedelta(days=30)),
        "exam_date": str(TODAY + timedelta(days=28)),
        **overrides,
    }
    r = client.post("/api/v1/planners", json=body, headers=csrf(client))
    assert r.status_code == 201, r.text
    return r.json()


def test_planner_lifecycle(client):
    register(client)
    planner = make_planner(client)
    pid = planner["id"]

    subject = client.post(f"/api/v1/planners/{pid}/subjects", json={"name": "DBMS", "color": "#BFE3C9", "target_hours": 20}, headers=csrf(client)).json()
    t1 = client.post(f"/api/v1/subjects/{subject['id']}/topics", json={"title": "ER model"}, headers=csrf(client)).json()
    t2 = client.post(f"/api/v1/subjects/{subject['id']}/topics", json={"title": "Normalization"}, headers=csrf(client)).json()
    assert (t1["order_index"], t2["order_index"]) == (0, 1)

    r = client.put(f"/api/v1/subjects/{subject['id']}/topics/order", json={"topic_ids": [t2["id"], t1["id"]]}, headers=csrf(client))
    assert [t["title"] for t in r.json()] == ["Normalization", "ER model"]
    client.patch(f"/api/v1/topics/{t1['id']}", json={"status": "completed"}, headers=csrf(client))

    detail = client.get(f"/api/v1/planners/{pid}").json()
    assert [t["title"] for t in detail["subjects"][0]["topics"]] == ["Normalization", "ER model"]
    assert (detail["topics_done"], detail["topics_total"], detail["subject_count"]) == (1, 2, 1)

    listed = client.get("/api/v1/planners").json()
    assert len(listed) == 1 and listed[0]["topics_done"] == 1

    assert client.delete(f"/api/v1/planners/{pid}", headers=csrf(client)).status_code == 204
    assert client.get("/api/v1/planners").json() == []
    assert client.get(f"/api/v1/planners/{pid}").status_code == 404


def test_planner_dates_validated(client):
    register(client)
    r = client.post(
        "/api/v1/planners",
        json={"title": "Bad", "start_date": str(TODAY), "end_date": str(TODAY - timedelta(days=1))},
        headers=csrf(client),
    )
    assert r.status_code == 422
    pid = make_planner(client)["id"]
    r = client.patch(f"/api/v1/planners/{pid}", json={"end_date": str(TODAY - timedelta(days=3))}, headers=csrf(client))
    assert r.status_code == 422 and "End date" in r.json()["detail"]


def test_task_scheduling(client):
    register(client)
    pid = make_planner(client)["id"]
    subject = client.post(f"/api/v1/planners/{pid}/subjects", json={"name": "OS"}, headers=csrf(client)).json()
    topic = client.post(f"/api/v1/subjects/{subject['id']}/topics", json={"title": "Paging"}, headers=csrf(client)).json()

    # A topic alone is enough: the subject is filled in from it.
    r = client.post(
        "/api/v1/tasks",
        json={"planner_id": pid, "topic_id": topic["id"], "title": "Read paging", "scheduled_date": str(TODAY), "start_time": "09:30", "duration_minutes": 45},
        headers=csrf(client),
    )
    assert r.status_code == 201, r.text
    task = r.json()
    assert (task["subject"], task["topic"], task["start_time"]) == ("OS", "Paging", "09:30:00")

    r = client.post("/api/v1/tasks", json={"planner_id": pid, "title": "Too late", "scheduled_date": str(TODAY + timedelta(days=90))}, headers=csrf(client))
    assert r.status_code == 422

    r = client.patch(f"/api/v1/tasks/{task['id']}", json={"scheduled_date": str(TODAY + timedelta(days=1)), "status": "completed"}, headers=csrf(client))
    assert r.json()["status"] == "completed"

    week = client.get(f"/api/v1/tasks?start={TODAY}&end={TODAY + timedelta(days=6)}").json()
    assert [t["scheduled_date"] for t in week] == [str(TODAY + timedelta(days=1))]
    assert client.get(f"/api/v1/tasks?start={TODAY}&end={TODAY + timedelta(days=100)}").status_code == 422

    # Deleting the subject keeps the task but drops its labels.
    client.delete(f"/api/v1/subjects/{subject['id']}", headers=csrf(client))
    task = client.get(f"/api/v1/tasks?start={TODAY}&end={TODAY + timedelta(days=6)}").json()[0]
    assert (task["subject"], task["topic"]) == (None, None)

    assert client.delete(f"/api/v1/tasks/{task['id']}", headers=csrf(client)).status_code == 204


def test_students_cannot_touch_each_others_planners(client):
    register(client, "owner@example.com")
    pid = make_planner(client)["id"]
    subject = client.post(f"/api/v1/planners/{pid}/subjects", json={"name": "CN"}, headers=csrf(client)).json()
    topic = client.post(f"/api/v1/subjects/{subject['id']}/topics", json={"title": "TCP"}, headers=csrf(client)).json()
    task = client.post("/api/v1/tasks", json={"planner_id": pid, "title": "Mine", "scheduled_date": str(TODAY)}, headers=csrf(client)).json()

    other = TestClient(app)
    register(other, "intruder@example.com")
    h = csrf(other)
    own_pid = make_planner(other)["id"]
    assert other.get(f"/api/v1/planners/{pid}").status_code == 404
    assert other.patch(f"/api/v1/planners/{pid}", json={"title": "x"}, headers=h).status_code == 404
    assert other.post(f"/api/v1/planners/{pid}/subjects", json={"name": "x"}, headers=h).status_code == 404
    assert other.patch(f"/api/v1/subjects/{subject['id']}", json={"name": "x"}, headers=h).status_code == 404
    assert other.post(f"/api/v1/subjects/{subject['id']}/topics", json={"title": "x"}, headers=h).status_code == 404
    assert other.delete(f"/api/v1/topics/{topic['id']}", headers=h).status_code == 404
    assert other.patch(f"/api/v1/tasks/{task['id']}", json={"title": "x"}, headers=h).status_code == 404
    assert other.delete(f"/api/v1/tasks/{task['id']}", headers=h).status_code == 404
    assert other.get(f"/api/v1/tasks?start={TODAY}&end={TODAY}").json() == []
    # Linking someone else's subject into your own planner is refused too.
    r = other.post("/api/v1/tasks", json={"planner_id": own_pid, "subject_id": subject["id"], "title": "x", "scheduled_date": str(TODAY)}, headers=h)
    assert r.status_code == 422
    assert other.post(f"/api/v1/planners/{pid}/subjects", json={"name": "x"}).status_code == 403  # no CSRF header

    assert client.get(f"/api/v1/planners/{pid}").json()["title"] == "Semester 5"


def test_chapters_group_topics(client):
    register(client)
    pid = make_planner(client)["id"]
    h = csrf(client)
    os_ = client.post(f"/api/v1/planners/{pid}/subjects", json={"name": "OS"}, headers=h).json()
    cn = client.post(f"/api/v1/planners/{pid}/subjects", json={"name": "CN"}, headers=h).json()
    unit1 = client.post(f"/api/v1/subjects/{os_['id']}/chapters", json={"title": "Unit 1: Processes"}, headers=h).json()
    unit2 = client.post(f"/api/v1/subjects/{os_['id']}/chapters", json={"title": "Unit 2: Memory"}, headers=h).json()
    assert (unit1["order_index"], unit2["order_index"]) == (0, 1)

    paging = client.post(f"/api/v1/subjects/{os_['id']}/topics", json={"title": "Paging", "chapter_id": unit2["id"]}, headers=h).json()
    loose = client.post(f"/api/v1/subjects/{os_['id']}/topics", json={"title": "Intro"}, headers=h).json()
    assert (paging["chapter_id"], loose["chapter_id"]) == (unit2["id"], None)

    # A topic can move between chapters of its own subject, or out of one, but not into another subject's chapter.
    assert client.patch(f"/api/v1/topics/{loose['id']}", json={"chapter_id": unit1["id"]}, headers=h).json()["chapter_id"] == unit1["id"]
    assert client.patch(f"/api/v1/topics/{loose['id']}", json={"chapter_id": None}, headers=h).json()["chapter_id"] is None
    cn_unit = client.post(f"/api/v1/subjects/{cn['id']}/chapters", json={"title": "Layers"}, headers=h).json()
    assert client.patch(f"/api/v1/topics/{loose['id']}", json={"chapter_id": cn_unit["id"]}, headers=h).status_code == 422
    assert client.post(f"/api/v1/subjects/{os_['id']}/topics", json={"title": "x", "chapter_id": cn_unit["id"]}, headers=h).status_code == 422

    assert client.patch(f"/api/v1/chapters/{unit2['id']}", json={"title": "Unit 2: Memory Mgmt"}, headers=h).json()["title"] == "Unit 2: Memory Mgmt"
    subject = client.get(f"/api/v1/planners/{pid}").json()["subjects"][0]
    assert [c["title"] for c in subject["chapters"]] == ["Unit 1: Processes", "Unit 2: Memory Mgmt"]

    # Deleting a chapter keeps its topics, ungrouped.
    assert client.delete(f"/api/v1/chapters/{unit2['id']}", headers=h).status_code == 204
    subject = client.get(f"/api/v1/planners/{pid}").json()["subjects"][0]
    assert [c["title"] for c in subject["chapters"]] == ["Unit 1: Processes"]
    assert {t["title"]: t["chapter_id"] for t in subject["topics"]} == {"Paging": None, "Intro": None}

    other = TestClient(app)
    register(other, "intruder@example.com")
    oh = csrf(other)
    assert other.patch(f"/api/v1/chapters/{unit1['id']}", json={"title": "x"}, headers=oh).status_code == 404
    assert other.delete(f"/api/v1/chapters/{unit1['id']}", headers=oh).status_code == 404
    assert other.post(f"/api/v1/subjects/{os_['id']}/chapters", json={"title": "x"}, headers=oh).status_code == 404
