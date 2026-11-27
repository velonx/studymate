import json
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import csrf, register

TODAY = datetime.now(ZoneInfo("Asia/Kolkata")).date()


def build_data(client: TestClient) -> dict:
    h = csrf(client)
    planner = client.post("/api/v1/planners", json={"title": "Sem 5", "start_date": str(TODAY), "end_date": str(TODAY + timedelta(days=20))}, headers=h).json()
    subject = client.post(f"/api/v1/planners/{planner['id']}/subjects", json={"name": "Operating Systems"}, headers=h).json()
    chapter = client.post(f"/api/v1/subjects/{subject['id']}/chapters", json={"title": "Unit 2: Memory"}, headers=h).json()
    topic = client.post(f"/api/v1/subjects/{subject['id']}/topics", json={"title": "Paging", "chapter_id": chapter["id"]}, headers=h).json()
    task = client.post("/api/v1/tasks", json={"planner_id": planner["id"], "topic_id": topic["id"], "title": "Study paging", "scheduled_date": str(TODAY)}, headers=h).json()
    client.patch(f"/api/v1/tasks/{task['id']}/complete", json={"completed": True}, headers=h)
    client.post("/api/v1/notes", json={"title": "Paging notes", "content": "Frames and pages", "topic_id": topic["id"]}, headers=h)
    client.post("/api/v1/mistakes", json={"question": "What is thrashing?", "subject_id": subject["id"]}, headers=h)
    client.put("/api/v1/weekly-reviews", json={"planner_id": planner["id"], "week_start": str(TODAY), "weak_topic_ids": [topic["id"]], "rating": 4}, headers=h)
    return planner


def test_export_then_import_into_another_account(client):
    register(client, "first@example.com")
    build_data(client)
    r = client.get("/api/v1/account/export")
    assert r.status_code == 200 and "attachment" in r.headers["content-disposition"]
    export = r.json()
    assert export["format"] == "studymate-export" and export["version"] == 1
    assert "password" not in json.dumps(export).lower()
    assert export["planners"][0]["tasks"][0]["status"] == "completed"

    other = TestClient(app)
    register(other, "second@example.com")
    h = csrf(other)
    preview = other.post("/api/v1/account/import", content=json.dumps(export), headers=h).json()  # dry run by default
    assert preview["dry_run"] is True
    assert preview["counts"] == {"planners": 1, "subjects": 1, "chapters": 1, "topics": 1, "tasks": 1, "weekly_reviews": 1, "notes": 1, "mistakes": 1, "routine_blocks": 0, "templates": 0}
    assert other.get("/api/v1/planners").json() == [] and other.get("/api/v1/notes").json() == []

    done = other.post("/api/v1/account/import?dry_run=false", content=json.dumps(export), headers=h).json()
    assert done["dry_run"] is False and done["warnings"] == []
    planner = other.get("/api/v1/planners").json()[0]
    detail = other.get(f"/api/v1/planners/{planner['id']}").json()
    topic = detail["subjects"][0]["topics"][0]
    assert topic["title"] == "Paging" and topic["chapter_id"] == detail["subjects"][0]["chapters"][0]["id"]
    assert planner["tasks_done"] == 1
    note = other.get("/api/v1/notes").json()[0]
    assert note["topic"] == "Paging" and note["topic_id"] == topic["id"]  # links remapped to the new rows
    assert other.get("/api/v1/mistakes").json()[0]["subject"] == "Operating Systems"
    review = other.get(f"/api/v1/weekly-reviews?planner_id={planner['id']}").json()[0]
    assert [t["title"] for t in review["weak_topics"]] == ["Paging"]

    # Importing again adds a second copy; nothing is overwritten.
    other.post("/api/v1/account/import?dry_run=false", content=json.dumps(export), headers=h)
    assert len(other.get("/api/v1/planners").json()) == 2
    # The original account is untouched.
    assert len(client.get("/api/v1/planners").json()) == 1


def test_import_rejects_bad_files(client):
    register(client)
    h = csrf(client)
    assert client.post("/api/v1/account/import", content=b"not json", headers=h).status_code == 422
    assert client.post("/api/v1/account/import", content=json.dumps({"format": "other", "version": 1, "exported_at": "2026-01-01T00:00:00Z"}), headers=h).status_code == 422
    assert client.post("/api/v1/account/import", content=b"{}").status_code == 403  # CSRF

    # Links pointing outside the file are dropped, not trusted.
    stray = {"format": "studymate-export", "version": 1, "exported_at": "2026-01-01T00:00:00Z",
             "notes": [{"title": "Loose", "subject_id": "00000000-0000-0000-0000-000000000000"}]}
    r = client.post("/api/v1/account/import?dry_run=false", content=json.dumps(stray), headers=h).json()
    assert r["counts"]["notes"] == 1 and r["warnings"]
    assert client.get("/api/v1/notes").json()[0]["subject_id"] is None


def test_search_only_finds_own_data(client):
    register(client, "owner@example.com")
    build_data(client)
    kinds = {hit["kind"] for hit in client.get("/api/v1/search?q=pag").json()}
    assert {"topic", "task", "note"} <= kinds
    assert client.get("/api/v1/search?q=thrash").json()[0]["kind"] == "mistake"
    assert client.get("/api/v1/search?q=%25%25").json() == []  # wildcards are literal

    other = TestClient(app)
    register(other, "intruder@example.com")
    assert other.get("/api/v1/search?q=pag").json() == []


def test_accent_colour_follows_theme_by_default(client):
    me = register(client)
    assert me["preferences"]["accent_color"] == "default"
    h = csrf(client)
    assert client.patch("/api/v1/preferences", json={"accent_color": "#2F6FED"}, headers=h).json()["preferences"]["accent_color"] == "#2F6FED"
    assert client.patch("/api/v1/preferences", json={"accent_color": "default"}, headers=h).status_code == 200
    assert client.patch("/api/v1/preferences", json={"accent_color": "red"}, headers=h).status_code == 422
