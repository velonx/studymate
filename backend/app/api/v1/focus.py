"""Focus timer: start a study session, pause/resume, finish, and see how long you've really studied."""

import uuid
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.models import Planner, StudySession, StudyTask, Subject, Topic, User
from app.schemas.focus import DayFocus, FinishOut, FocusFinish, FocusOut, FocusStart, FocusSummary, SubjectFocus
from app.services import focus as clock
from app.services.planners import owned_planner, owned_subject, owned_task, owned_topic, resolve_links

router = APIRouter(prefix="/focus", tags=["focus"])
write = [Depends(csrf_protect)]
MAX_RANGE_DAYS = 90


def _rows_query(user: User):
    """Sessions with the names to show, in one query."""
    return (
        select(StudySession, Subject.name, Subject.color, Topic.title, StudyTask.title)
        .outerjoin(Subject, StudySession.subject_id == Subject.id)
        .outerjoin(Topic, StudySession.topic_id == Topic.id)
        .outerjoin(StudyTask, StudySession.task_id == StudyTask.id)
        .where(StudySession.user_id == user.id)
    )


def _out(row, at: datetime) -> FocusOut:
    s, subject, color, topic, task_title = row
    return FocusOut(
        id=s.id, status=s.status, mode=s.mode, planned_minutes=s.planned_minutes, label=s.label,
        planner_id=s.planner_id, subject_id=s.subject_id, subject=subject, subject_color=color,
        topic_id=s.topic_id, topic=topic, task_id=s.task_id, task_title=task_title,
        started_at=clock.aware(s.started_at), ended_at=clock.aware(s.ended_at),
        base_seconds=s.accumulated_seconds, resumed_at=clock.aware(s.last_resumed_at), server_now=at,
    )


def _one(db, user: User, session_id: uuid.UUID):
    row = db.execute(_rows_query(user).where(StudySession.id == session_id)).first()
    if not row:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Session not found")
    return row


def _active_row(db, user: User):
    return db.execute(_rows_query(user).where(StudySession.ended_at.is_(None))).first()


@router.get("/active", response_model=FocusOut | None)
def active(user: CurrentUser, db: DbSession):
    row = _active_row(db, user)
    return _out(row, clock.now()) if row else None


@router.post("/sessions", response_model=FocusOut, status_code=201, dependencies=write)
def start(body: FocusStart, user: CurrentUser, db: DbSession):
    if _active_row(db, user):
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have a focus session running. Finish it first.")

    planner_id, subject_id, topic_id, task_id, label = body.planner_id, body.subject_id, body.topic_id, None, (body.label or "").strip() or None
    if body.task_id:
        task = owned_task(db, user, body.task_id)
        planner_id, subject_id, topic_id, task_id = task.planner_id, task.subject_id, task.topic_id, task.id
        label = label or task.title
    elif topic_id:
        topic = owned_topic(db, user, topic_id)
        subject_id, planner_id = topic.subject_id, topic.subject.planner_id
        label = label or topic.title
    elif subject_id:
        subject = owned_subject(db, user, subject_id)
        planner_id = subject.planner_id
        label = label or subject.name
    elif planner_id:
        owned_planner(db, user, planner_id)
    if planner_id and body.planner_id and planner_id != body.planner_id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "That doesn't belong to the planner you picked.")
    if planner_id:
        subject_id, topic_id = resolve_links(db, planner_id, subject_id, topic_id)

    at = clock.now()
    session = StudySession(
        user_id=user.id, planner_id=planner_id, subject_id=subject_id, topic_id=topic_id, task_id=task_id, label=label,
        mode=body.mode, planned_minutes=body.planned_minutes, status="running", started_at=at, last_resumed_at=at, accumulated_seconds=0,
    )
    db.add(session)
    try:
        db.commit()
    except IntegrityError:  # two devices started at once: the unique index let only one through
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have a focus session running. Finish it first.") from None
    return _out(_one(db, user, session.id), at)


def _unfinished(db, user: User, session_id: uuid.UUID) -> StudySession:
    s = _one(db, user, session_id)[0]
    if s.status == "finished":
        raise HTTPException(status.HTTP_409_CONFLICT, "That session is already finished.")
    return s


@router.post("/sessions/{session_id}/pause", response_model=FocusOut, dependencies=write)
def pause(session_id: uuid.UUID, user: CurrentUser, db: DbSession):
    s = _unfinished(db, user, session_id)
    at = clock.now()
    if s.status == "running":
        clock.pause(s, at)
        db.commit()
    return _out(_one(db, user, session_id), at)


@router.post("/sessions/{session_id}/resume", response_model=FocusOut, dependencies=write)
def resume(session_id: uuid.UUID, user: CurrentUser, db: DbSession):
    s = _unfinished(db, user, session_id)
    at = clock.now()
    if s.status == "paused":
        clock.resume(s, at)
        db.commit()
    return _out(_one(db, user, session_id), at)


@router.post("/sessions/{session_id}/finish", response_model=FinishOut, dependencies=write)
def finish(session_id: uuid.UUID, user: CurrentUser, db: DbSession, body: FocusFinish | None = None):
    s = _unfinished(db, user, session_id)
    at = clock.now()
    clock.finish(s, at)
    saved = s.accumulated_seconds >= clock.MIN_SAVED_SECONDS
    task_completed = False
    if saved and body and body.complete_task and s.task_id:
        task = db.get(StudyTask, s.task_id)
        if task and task.status != "completed":
            task.status, task.completed_at, task_completed = "completed", at, True
    out = _out(_one(db, user, session_id), at)
    if not saved:  # a mis-tap: don't keep a 3-second "session"
        db.delete(s)
    db.commit()
    return FinishOut(session=out, saved=saved, task_completed=task_completed)


@router.delete("/sessions/{session_id}", status_code=204, dependencies=write)
def delete(session_id: uuid.UUID, user: CurrentUser, db: DbSession):
    """Throw away a running session, or remove a finished one from your history."""
    db.delete(_one(db, user, session_id)[0])
    db.commit()
    return Response(status_code=204)


@router.get("/sessions", response_model=list[FocusOut])
def recent(user: CurrentUser, db: DbSession, limit: int = Query(default=20, ge=1, le=100)):
    at = clock.now()
    rows = db.execute(_rows_query(user).where(StudySession.status == "finished").order_by(StudySession.started_at.desc()).limit(limit)).all()
    return [_out(r, at) for r in rows]


@router.get("/summary", response_model=FocusSummary)
def summary(user: CurrentUser, db: DbSession, days: int = Query(default=7, ge=1, le=MAX_RANGE_DAYS)):
    tz = ZoneInfo(user.profile.timezone)
    today = datetime.now(tz).date()
    first = today - timedelta(days=days - 1)
    # Wide UTC window around the local range; exact local-date filtering happens below.
    lo = datetime.combine(first, datetime.min.time(), tzinfo=tz).astimezone(UTC) - timedelta(hours=1)
    rows = db.execute(
        _rows_query(user).where(StudySession.status == "finished", StudySession.started_at >= lo)
    ).all()

    per_day: dict = {first + timedelta(days=i): 0 for i in range(days)}
    per_subject: dict = {}
    longest = count = 0
    all_days: set = set()
    for s, subject, color, _topic, _task in rows:
        d = clock.local_date(s.started_at, tz)
        if d not in per_day:
            continue
        secs = s.accumulated_seconds
        per_day[d] += secs
        count += 1
        longest = max(longest, secs)
        key = s.subject_id
        entry = per_subject.setdefault(key, [subject or "No subject", color, 0])
        entry[2] += secs
        all_days.add(d)

    # Streak looks further back than the chart range.
    recent_days = {
        clock.local_date(r[0].started_at, tz)
        for r in db.execute(_rows_query(user).where(StudySession.status == "finished", StudySession.started_at >= datetime.now(UTC) - timedelta(days=400))).all()
    }
    return FocusSummary(
        today=today,
        today_seconds=per_day.get(today, 0),
        range_seconds=sum(per_day.values()),
        sessions=count,
        longest_seconds=longest,
        streak_days=clock.streak(recent_days, today),
        by_day=[DayFocus(date=d, seconds=v) for d, v in per_day.items()],
        by_subject=sorted((SubjectFocus(subject_id=k, name=v[0], color=v[1], seconds=v[2]) for k, v in per_subject.items()), key=lambda x: -x.seconds),
    )
