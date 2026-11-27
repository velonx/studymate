"""Ownership-checked lookups and serializers for planners, subjects, topics and tasks.

Every lookup joins back to Planner.user_id so a student can only ever reach their
own rows; anything else is reported as 404 so ids of other students' data leak nothing.
"""

import uuid

from fastapi import HTTPException, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, selectinload

from app.models import Chapter, Planner, PlannerWeek, StudyTask, Subject, Topic, User
from app.schemas.planner import PlannerDetail, PlannerSummary, SubjectOut, TaskDetail, WeekOut


def _not_found(what: str) -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, f"{what} not found")


def _live_planners(user: User):
    return select(Planner).where(Planner.user_id == user.id, Planner.deleted_at.is_(None))


def owned_planner(db: Session, user: User, planner_id: uuid.UUID) -> Planner:
    planner = db.scalar(_live_planners(user).where(Planner.id == planner_id))
    if not planner:
        raise _not_found("Planner")
    return planner


def owned_subject(db: Session, user: User, subject_id: uuid.UUID) -> Subject:
    subject = db.scalar(
        select(Subject).join(Planner).where(Subject.id == subject_id, Planner.user_id == user.id, Planner.deleted_at.is_(None))
    )
    if not subject:
        raise _not_found("Subject")
    return subject


def owned_topic(db: Session, user: User, topic_id: uuid.UUID) -> Topic:
    topic = db.scalar(
        select(Topic)
        .join(Subject)
        .join(Planner)
        .where(Topic.id == topic_id, Planner.user_id == user.id, Planner.deleted_at.is_(None))
    )
    if not topic:
        raise _not_found("Topic")
    return topic


def owned_chapter(db: Session, user: User, chapter_id: uuid.UUID) -> Chapter:
    chapter = db.scalar(
        select(Chapter)
        .join(Subject)
        .join(Planner)
        .where(Chapter.id == chapter_id, Planner.user_id == user.id, Planner.deleted_at.is_(None))
    )
    if not chapter:
        raise _not_found("Chapter")
    return chapter


def check_chapter(db: Session, subject_id: uuid.UUID, chapter_id: uuid.UUID | None) -> None:
    """A topic may only sit in a chapter of its own subject."""
    if chapter_id is None:
        return
    chapter = db.get(Chapter, chapter_id)
    if not chapter or chapter.subject_id != subject_id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Chapter does not belong to this subject")


def owned_task(db: Session, user: User, task_id: uuid.UUID) -> StudyTask:
    task = db.scalar(
        select(StudyTask).join(Planner).where(StudyTask.id == task_id, Planner.user_id == user.id, Planner.deleted_at.is_(None))
    )
    if not task:
        raise _not_found("Task")
    return task


def resolve_links(db: Session, planner_id: uuid.UUID, subject_id: uuid.UUID | None, topic_id: uuid.UUID | None) -> tuple[uuid.UUID | None, uuid.UUID | None]:
    """Check that a task's subject/topic belong to its planner; a topic implies its subject."""
    if topic_id:
        topic = db.get(Topic, topic_id)
        if not topic or topic.subject.planner_id != planner_id or (subject_id and topic.subject_id != subject_id):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Topic does not belong to this planner's subject")
        subject_id = topic.subject_id
    if subject_id:
        subject = db.get(Subject, subject_id)
        if not subject or subject.planner_id != planner_id:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Subject does not belong to this planner")
    return subject_id, topic_id


def _stats(db: Session, planner_ids: list[uuid.UUID]) -> dict[uuid.UUID, dict[str, int]]:
    stats = {pid: dict(subject_count=0, topics_total=0, topics_done=0, tasks_total=0, tasks_done=0) for pid in planner_ids}
    if not planner_ids:
        return stats
    done_topic = case((Topic.status == "completed", 1), else_=0)
    for pid, subjects, topics, topics_done in db.execute(
        select(Subject.planner_id, func.count(func.distinct(Subject.id)), func.count(Topic.id), func.coalesce(func.sum(done_topic), 0))
        .outerjoin(Topic, Topic.subject_id == Subject.id)
        .where(Subject.planner_id.in_(planner_ids))
        .group_by(Subject.planner_id)
    ):
        stats[pid].update(subject_count=subjects, topics_total=topics, topics_done=int(topics_done))
    done_task = case((StudyTask.status == "completed", 1), else_=0)
    for pid, total, done in db.execute(
        select(StudyTask.planner_id, func.count(StudyTask.id), func.coalesce(func.sum(done_task), 0))
        .where(StudyTask.planner_id.in_(planner_ids))
        .group_by(StudyTask.planner_id)
    ):
        stats[pid].update(tasks_total=total, tasks_done=int(done))
    return stats


def list_planners(db: Session, user: User) -> list[PlannerSummary]:
    planners = db.scalars(_live_planners(user).order_by(Planner.status, Planner.start_date.desc())).all()
    stats = _stats(db, [p.id for p in planners])
    return [PlannerSummary.model_validate(p).model_copy(update=stats[p.id]) for p in planners]


def planner_detail(db: Session, planner: Planner) -> PlannerDetail:
    db.refresh(planner)
    subjects = db.scalars(
        select(Subject).where(Subject.planner_id == planner.id).options(selectinload(Subject.topics), selectinload(Subject.chapters)).order_by(Subject.created_at)
    ).all()
    summary = PlannerSummary.model_validate(planner).model_copy(update=_stats(db, [planner.id])[planner.id])
    weeks = db.scalars(select(PlannerWeek).where(PlannerWeek.planner_id == planner.id).order_by(PlannerWeek.week_number)).all()
    return PlannerDetail(
        **summary.model_dump(),
        subjects=[SubjectOut.model_validate(s) for s in subjects],
        weeks=[WeekOut.model_validate(w) for w in weeks],
    )


def week_count(planner: Planner) -> int:
    """Roadmap weeks are 7-day blocks counted from the planner's start date."""
    return (planner.end_date - planner.start_date).days // 7 + 1


def task_detail(task: StudyTask) -> TaskDetail:
    return TaskDetail(
        id=task.id,
        planner_id=task.planner_id,
        planner_title=task.planner.title,
        subject_id=task.subject_id,
        subject=task.subject.name if task.subject else None,
        subject_color=task.subject.color if task.subject else None,
        topic_id=task.topic_id,
        topic=task.topic.title if task.topic else None,
        title=task.title,
        description=task.description,
        scheduled_date=task.scheduled_date,
        start_time=task.start_time,
        duration_minutes=task.duration_minutes,
        priority=task.priority,
        status=task.status,
    )
