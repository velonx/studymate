"""Every route that takes an id must refuse another student's id.

The sweep discovers routes from the app's OpenAPI schema, so a new route is covered (or the test
fails because it doesn't know the new id type) without anyone remembering to add it.
After the intruder tries everything, the owner's full export must be unchanged.
"""

import re
from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import csrf, register

TODAY = date.today()
# Path parameters that name shared, non-private things (e.g. a built-in template). Routes
# using only these are skipped; add a parameter here only if it can never identify student data.
PUBLIC_PARAMS = {"key"}

# Plausible bodies so requests get past validation and reach the ownership check.
BODIES = {
    "PATCH": {"title": "hijacked", "name": "hijacked", "status": "completed", "completed": True, "question": "hijacked", "pinned": True},
    "POST": {"title": "hijacked", "name": "hijacked", "question": "hijacked", "got_it_right": True, "completed": True},
    "PUT": {"topic_ids": [], "title": "hijacked", "goal": "hijacked"},
    "DELETE": None,
    "GET": None,
}


def owner_data(client: TestClient) -> dict[str, str]:
    h = csrf(client)
    planner = client.post("/api/v1/planners", json={"title": "Owner plan", "start_date": str(TODAY), "end_date": str(TODAY + timedelta(days=10))}, headers=h).json()
    subject = client.post(f"/api/v1/planners/{planner['id']}/subjects", json={"name": "Owner subject"}, headers=h).json()
    chapter = client.post(f"/api/v1/subjects/{subject['id']}/chapters", json={"title": "Owner chapter"}, headers=h).json()
    topic = client.post(f"/api/v1/subjects/{subject['id']}/topics", json={"title": "Owner topic", "chapter_id": chapter["id"]}, headers=h).json()
    task = client.post("/api/v1/tasks", json={"planner_id": planner["id"], "topic_id": topic["id"], "title": "Owner task", "scheduled_date": str(TODAY)}, headers=h).json()
    note = client.post("/api/v1/notes", json={"title": "Owner note", "topic_id": topic["id"]}, headers=h).json()
    mistake = client.post("/api/v1/mistakes", json={"question": "Owner mistake"}, headers=h).json()
    client.put(f"/api/v1/planners/{planner['id']}/weeks/1", json={"title": "Owner week", "goal": "Owner goal"}, headers=h)
    block = client.post("/api/v1/routine", json={"title": "Owner block", "start_time": "07:00", "end_time": "07:45"}, headers=h).json()
    session = client.post("/api/v1/focus/sessions", json={"task_id": task["id"], "mode": "stopwatch"}, headers=h).json()
    template = client.post(f"/api/v1/planners/{planner['id']}/save-as-template", json={"title": "Owner template"}, headers=h).json()
    proposal = client.post("/api/v1/plan-proposals", headers=h, json={
        "title": "Owner proposal", "start_date": str(TODAY), "end_date": str(TODAY + timedelta(days=5)), "study_days": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
        "subjects": [{"name": "X", "chapters": [{"topics": [{"title": "Y"}]}]}],
    }).json()
    return {
        "planner_id": planner["id"], "subject_id": subject["id"], "chapter_id": chapter["id"], "topic_id": topic["id"],
        "task_id": task["id"], "note_id": note["id"], "mistake_id": mistake["id"], "proposal_id": proposal["id"],
        "block_id": block["id"], "week_number": "1", "template_id": template["id"], "session_id": session["id"],
    }


def test_no_route_lets_another_student_touch_owner_data(client):
    register(client, "owner@example.com")
    ids = owner_data(client)
    before = client.get("/api/v1/account/export").json()
    before.pop("exported_at")

    intruder = TestClient(app)
    register(intruder, "intruder@example.com")
    h = csrf(intruder)

    tried = 0
    # The public schema lists every route, however routers are nested internally.
    for template, operations in app.openapi()["paths"].items():
        params = re.findall(r"{(\w+)}", template)
        if not params or set(params) <= PUBLIC_PARAMS:
            continue
        unknown = [p for p in params if p not in ids]
        assert not unknown, f"{template}: add an owner fixture for {unknown} so the sweep covers it"
        path = template
        for p in params:
            path = path.replace("{" + p + "}", ids[p])
        for method in operations:
            method = method.upper()
            r = intruder.request(method, path, json=BODIES.get(method), headers=h)
            assert not 200 <= r.status_code < 300, f"{method} {template} returned {r.status_code} to another student"
            assert r.status_code in (403, 404, 409, 422), f"{method} {template}: unexpected {r.status_code}"
            tried += 1

    # Query-parameter routes that take an id.
    assert intruder.get(f"/api/v1/weekly-reviews?planner_id={ids['planner_id']}").status_code == 404
    assert intruder.get(f"/api/v1/weekly-reviews/week?planner_id={ids['planner_id']}").status_code == 404
    assert intruder.get(f"/api/v1/tasks?start={TODAY}&end={TODAY}&planner_id={ids['planner_id']}").json() == []
    assert intruder.put("/api/v1/weekly-reviews", json={"planner_id": ids["planner_id"], "week_start": str(TODAY)}, headers=h).status_code == 404
    assert intruder.post("/api/v1/tasks", json={"planner_id": ids["planner_id"], "title": "x", "scheduled_date": str(TODAY)}, headers=h).status_code == 404
    assert intruder.post("/api/v1/notes", json={"title": "x", "planner_id": ids["planner_id"]}, headers=h).status_code == 404

    assert tried >= 20  # sanity: the sweep really ran (24 id routes today)
    after = client.get("/api/v1/account/export").json()
    after.pop("exported_at")
    assert after == before, "another student's requests changed the owner's data"
    assert [b["title"] for b in client.get("/api/v1/routine").json()] == ["Owner block"]
    assert intruder.get("/api/v1/routine").json() == []
    assert [t["title"] for t in client.get("/api/v1/planner-templates").json() if t["source"] == "mine"] == ["Owner template"]
    assert not [t for t in intruder.get("/api/v1/planner-templates").json() if t["source"] == "mine"]
