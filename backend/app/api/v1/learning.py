"""Notes & learning journal, and the mistake notebook."""

import uuid
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.models import Mistake, Note, Planner, Subject, Topic, User
from app.schemas.learning import (
    Links,
    MistakeIn,
    MistakeOut,
    MistakeStatus,
    MistakeUpdate,
    NoteIn,
    NoteKind,
    NoteOut,
    NoteUpdate,
    ReviewIn,
)
from app.services.planners import owned_planner, owned_subject, owned_topic

router = APIRouter(tags=["learning"])
write = [Depends(csrf_protect)]
LINK_FIELDS = ("planner_id", "subject_id", "topic_id")
LIST_LIMIT = 300


def resolve_links(db: Session, user: User, links: Links) -> dict[str, uuid.UUID | None]:
    """Validate ownership and fill in parents: a topic implies its subject and planner."""
    if links.topic_id:
        topic = owned_topic(db, user, links.topic_id)
        return {"topic_id": topic.id, "subject_id": topic.subject_id, "planner_id": topic.subject.planner_id}
    if links.subject_id:
        subject = owned_subject(db, user, links.subject_id)
        return {"topic_id": None, "subject_id": subject.id, "planner_id": subject.planner_id}
    if links.planner_id:
        return {"topic_id": None, "subject_id": None, "planner_id": owned_planner(db, user, links.planner_id).id}
    return {"topic_id": None, "subject_id": None, "planner_id": None}


def _names(db: Session, rows) -> dict[str, dict]:
    """Look up display names for linked planners/subjects/topics in three queries."""
    ids = {f: {getattr(r, f) for r in rows if getattr(r, f)} for f in LINK_FIELDS}
    planners = {p.id: p for p in db.scalars(select(Planner).where(Planner.id.in_(ids["planner_id"])))} if ids["planner_id"] else {}
    subjects = {s.id: s for s in db.scalars(select(Subject).where(Subject.id.in_(ids["subject_id"])))} if ids["subject_id"] else {}
    topics = {t.id: t for t in db.scalars(select(Topic).where(Topic.id.in_(ids["topic_id"])))} if ids["topic_id"] else {}
    return {"planners": planners, "subjects": subjects, "topics": topics}


def _link_fields(row, names: dict) -> dict:
    planner = names["planners"].get(row.planner_id)
    subject = names["subjects"].get(row.subject_id)
    topic = names["topics"].get(row.topic_id)
    return {
        "planner_id": row.planner_id,
        "subject_id": row.subject_id,
        "topic_id": row.topic_id,
        # A soft-deleted planner hides its name but the note itself is kept.
        "planner": planner.title if planner and planner.deleted_at is None else None,
        "subject": subject.name if subject else None,
        "subject_color": subject.color if subject else None,
        "topic": topic.title if topic else None,
    }


def _note_out(n: Note, names: dict) -> NoteOut:
    return NoteOut(
        id=n.id, kind=n.kind, title=n.title, content=n.content, pinned=n.pinned,
        created_at=n.created_at, updated_at=n.updated_at, **_link_fields(n, names),
    )


def _mistake_out(m: Mistake, names: dict) -> MistakeOut:
    return MistakeOut(
        id=m.id, question=m.question, my_answer=m.my_answer, correct_explanation=m.correct_explanation,
        source=m.source, review_status=m.review_status, review_count=m.review_count,
        last_reviewed_at=m.last_reviewed_at, created_at=m.created_at, **_link_fields(m, names),
    )


def _search(column_a, column_b, q: str):
    pattern = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    return or_(column_a.ilike(pattern, escape="\\"), column_b.ilike(pattern, escape="\\"))


def _owned(db: Session, model, user: User, row_id: uuid.UUID, what: str):
    row = db.get(model, row_id)
    if not row or row.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{what} not found")
    return row


def _apply(db: Session, user: User, row, body, nullable: tuple[str, ...]) -> None:
    changes = body.model_dump(exclude_unset=True)
    if any(f in changes for f in LINK_FIELDS):
        # Links are replaced as a set: send all three (null to clear).
        for field, value in resolve_links(db, user, Links(**{f: changes.get(f) for f in LINK_FIELDS})).items():
            setattr(row, field, value)
    for field, value in changes.items():
        if field in LINK_FIELDS or (value is None and field not in nullable):
            continue
        setattr(row, field, value)


# ── Notes ─────────────────────────────────────────────────────────


@router.get("/notes", response_model=list[NoteOut])
def list_notes(
    user: CurrentUser,
    db: DbSession,
    q: str | None = Query(default=None, max_length=100),
    kind: NoteKind | None = None,
    planner_id: uuid.UUID | None = None,
    subject_id: uuid.UUID | None = None,
):
    query = select(Note).where(Note.user_id == user.id)
    if q:
        query = query.where(_search(Note.title, Note.content, q))
    if kind:
        query = query.where(Note.kind == kind)
    if planner_id:
        query = query.where(Note.planner_id == planner_id)
    if subject_id:
        query = query.where(Note.subject_id == subject_id)
    rows = db.scalars(query.order_by(Note.pinned.desc(), Note.updated_at.desc()).limit(LIST_LIMIT)).all()
    names = _names(db, rows)
    return [_note_out(n, names) for n in rows]


@router.post("/notes", response_model=NoteOut, status_code=201, dependencies=write)
def create_note(body: NoteIn, user: CurrentUser, db: DbSession):
    note = Note(user_id=user.id, **body.model_dump(exclude=set(LINK_FIELDS)), **resolve_links(db, user, body))
    db.add(note)
    db.commit()
    db.refresh(note)
    return _note_out(note, _names(db, [note]))


@router.patch("/notes/{note_id}", response_model=NoteOut, dependencies=write)
def update_note(note_id: uuid.UUID, body: NoteUpdate, user: CurrentUser, db: DbSession):
    note = _owned(db, Note, user, note_id, "Note")
    _apply(db, user, note, body, nullable=())
    db.commit()
    db.refresh(note)
    return _note_out(note, _names(db, [note]))


@router.delete("/notes/{note_id}", status_code=204, dependencies=write)
def delete_note(note_id: uuid.UUID, user: CurrentUser, db: DbSession):
    db.delete(_owned(db, Note, user, note_id, "Note"))
    db.commit()


# ── Mistake notebook ──────────────────────────────────────────────


@router.get("/mistakes", response_model=list[MistakeOut])
def list_mistakes(
    user: CurrentUser,
    db: DbSession,
    q: str | None = Query(default=None, max_length=100),
    review_status: MistakeStatus | None = Query(default=None, alias="status"),
    subject_id: uuid.UUID | None = None,
    topic_id: uuid.UUID | None = None,
):
    query = select(Mistake).where(Mistake.user_id == user.id)
    if q:
        query = query.where(_search(Mistake.question, Mistake.correct_explanation, q))
    if review_status:
        query = query.where(Mistake.review_status == review_status)
    if subject_id:
        query = query.where(Mistake.subject_id == subject_id)
    if topic_id:
        query = query.where(Mistake.topic_id == topic_id)
    rows = db.scalars(query.order_by(Mistake.created_at.desc()).limit(LIST_LIMIT)).all()
    names = _names(db, rows)
    return [_mistake_out(m, names) for m in rows]


@router.post("/mistakes", response_model=MistakeOut, status_code=201, dependencies=write)
def create_mistake(body: MistakeIn, user: CurrentUser, db: DbSession):
    mistake = Mistake(user_id=user.id, **body.model_dump(exclude=set(LINK_FIELDS)), **resolve_links(db, user, body))
    db.add(mistake)
    db.commit()
    db.refresh(mistake)
    return _mistake_out(mistake, _names(db, [mistake]))


@router.patch("/mistakes/{mistake_id}", response_model=MistakeOut, dependencies=write)
def update_mistake(mistake_id: uuid.UUID, body: MistakeUpdate, user: CurrentUser, db: DbSession):
    mistake = _owned(db, Mistake, user, mistake_id, "Mistake")
    _apply(db, user, mistake, body, nullable=("my_answer", "source"))
    db.commit()
    db.refresh(mistake)
    return _mistake_out(mistake, _names(db, [mistake]))


NEXT_STATUS: dict[bool, dict[str, Literal["new", "reviewing", "mastered"]]] = {
    True: {"new": "reviewing", "reviewing": "mastered", "mastered": "mastered"},
    False: {"new": "reviewing", "reviewing": "reviewing", "mastered": "reviewing"},
}


@router.post("/mistakes/{mistake_id}/review", response_model=MistakeOut, dependencies=write)
def review_mistake(mistake_id: uuid.UUID, body: ReviewIn, user: CurrentUser, db: DbSession):
    """Record one re-attempt: two correct answers in a row move a mistake to mastered."""
    mistake = _owned(db, Mistake, user, mistake_id, "Mistake")
    mistake.review_status = NEXT_STATUS[body.got_it_right][mistake.review_status]
    mistake.review_count += 1
    mistake.last_reviewed_at = datetime.now(UTC)
    db.commit()
    db.refresh(mistake)
    return _mistake_out(mistake, _names(db, [mistake]))


@router.delete("/mistakes/{mistake_id}", status_code=204, dependencies=write)
def delete_mistake(mistake_id: uuid.UUID, user: CurrentUser, db: DbSession):
    db.delete(_owned(db, Mistake, user, mistake_id, "Mistake"))
    db.commit()
