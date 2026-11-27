"""One search box across the student's own planners, topics, tasks, notes and mistakes."""

from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession
from app.models import Mistake, Note, Planner, StudyTask, Subject, Topic

router = APIRouter(tags=["search"])
PER_KIND = 6


class SearchHit(BaseModel):
    kind: Literal["planner", "topic", "task", "note", "mistake"]
    title: str
    subtitle: str
    url: str


def _like(q: str) -> str:
    return "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


@router.get("/search", response_model=list[SearchHit])
def search(user: CurrentUser, db: DbSession, q: str = Query(min_length=2, max_length=100)):
    pattern = _like(q.strip())
    live = (Planner.user_id == user.id, Planner.deleted_at.is_(None))
    hits: list[SearchHit] = []

    for p in db.scalars(select(Planner).where(*live, Planner.title.ilike(pattern, escape="\\")).limit(PER_KIND)):
        hits.append(SearchHit(kind="planner", title=p.title, subtitle=f"Planner · {p.status}", url=f"/planner/{p.id}"))

    for t, s, p in db.execute(
        select(Topic, Subject, Planner).join(Subject, Topic.subject_id == Subject.id).join(Planner)
        .where(*live, Topic.title.ilike(pattern, escape="\\")).limit(PER_KIND)
    ):
        hits.append(SearchHit(kind="topic", title=t.title, subtitle=f"{s.name} · {p.title}", url=f"/planner/{p.id}"))

    for t, p in db.execute(
        select(StudyTask, Planner).join(Planner).where(*live, StudyTask.title.ilike(pattern, escape="\\"))
        .order_by(StudyTask.scheduled_date.desc()).limit(PER_KIND)
    ):
        hits.append(SearchHit(kind="task", title=t.title, subtitle=f"{t.scheduled_date:%d %b} · {p.title}", url=f"/planner/{p.id}?tab=schedule"))

    for n in db.scalars(
        select(Note).where(Note.user_id == user.id, Note.title.ilike(pattern, escape="\\") | Note.content.ilike(pattern, escape="\\"))
        .order_by(Note.updated_at.desc()).limit(PER_KIND)
    ):
        hits.append(SearchHit(kind="note", title=n.title, subtitle=f"{n.kind.capitalize()} note", url="/notes"))

    for m in db.scalars(
        select(Mistake).where(Mistake.user_id == user.id, Mistake.question.ilike(pattern, escape="\\")).order_by(Mistake.created_at.desc()).limit(PER_KIND)
    ):
        hits.append(SearchHit(kind="mistake", title=m.question[:120], subtitle=f"Mistake · {m.review_status}", url="/mistakes"))
    return hits
