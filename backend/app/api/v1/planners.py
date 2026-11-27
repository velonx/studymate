import uuid
from datetime import UTC, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import func, select, update
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.models import Chapter, Mistake, Note, Planner, PlannerWeek, StudyTask, Subject, Topic
from app.schemas.planner import (
    ChapterIn,
    ChapterOut,
    ChapterUpdate,
    PlannerDetail,
    PlannerIn,
    PlannerSummary,
    PlannerUpdate,
    SubjectIn,
    SubjectOut,
    SubjectUpdate,
    TopicIn,
    TopicOut,
    TaskDetail,
    TopicUpdate,
    WeekIn,
    WeekOut,
)
from app.services.planners import (
    check_chapter, list_planners, owned_chapter, owned_planner, owned_subject, owned_topic, planner_detail, task_detail, week_count,
)

router = APIRouter(tags=["planners"])
write = [Depends(csrf_protect)]


# ── Planners ──────────────────────────────────────────────────────


@router.get("/planners", response_model=list[PlannerSummary])
def get_planners(user: CurrentUser, db: DbSession):
    return list_planners(db, user)


@router.post("/planners", response_model=PlannerDetail, status_code=201, dependencies=write)
def create_planner(body: PlannerIn, user: CurrentUser, db: DbSession):
    planner = Planner(user_id=user.id, generation_method="manual", status="active", **body.model_dump())
    db.add(planner)
    db.commit()
    return planner_detail(db, planner)


@router.get("/planners/{planner_id}", response_model=PlannerDetail)
def get_planner(planner_id: uuid.UUID, user: CurrentUser, db: DbSession):
    return planner_detail(db, owned_planner(db, user, planner_id))


@router.patch("/planners/{planner_id}", response_model=PlannerDetail, dependencies=write)
def update_planner(planner_id: uuid.UUID, body: PlannerUpdate, user: CurrentUser, db: DbSession):
    planner = owned_planner(db, user, planner_id)
    changes = body.model_dump(exclude_unset=True)
    if "study_rules" in changes and changes["study_rules"] is None:
        changes["study_rules"] = ""
    for field in ("title", "planner_type", "start_date", "end_date", "status"):
        if field in changes and changes[field] is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"{field.replace('_', ' ').capitalize()} cannot be empty")
    # Validate the merged result, not just the patch, so dates stay consistent.
    try:
        PlannerIn.model_validate({**{f: getattr(planner, f) for f in PlannerIn.model_fields}, **changes})
    except ValidationError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, e.errors()[0]["msg"].removeprefix("Value error, ")) from None
    for field, value in changes.items():
        setattr(planner, field, value)
    db.commit()
    return planner_detail(db, planner)


@router.delete("/planners/{planner_id}", status_code=204, dependencies=write)
def delete_planner(planner_id: uuid.UUID, user: CurrentUser, db: DbSession):
    # Soft delete: the planner disappears everywhere but can be recovered by support.
    owned_planner(db, user, planner_id).deleted_at = datetime.now(UTC)
    db.commit()


# ── Subjects ──────────────────────────────────────────────────────


@router.post("/planners/{planner_id}/subjects", response_model=SubjectOut, status_code=201, dependencies=write)
def create_subject(planner_id: uuid.UUID, body: SubjectIn, user: CurrentUser, db: DbSession):
    planner = owned_planner(db, user, planner_id)
    data = body.model_dump()
    if data["target_hours"] is not None:
        data["target_hours"] = Decimal(str(data["target_hours"]))
    subject = Subject(planner_id=planner.id, **data)
    db.add(subject)
    db.commit()
    db.refresh(subject)
    return subject


@router.patch("/subjects/{subject_id}", response_model=SubjectOut, dependencies=write)
def update_subject(subject_id: uuid.UUID, body: SubjectUpdate, user: CurrentUser, db: DbSession):
    subject = owned_subject(db, user, subject_id)
    for field, value in body.model_dump(exclude_unset=True).items():
        if value is None and field != "target_hours":
            continue
        setattr(subject, field, Decimal(str(value)) if field == "target_hours" and value is not None else value)
    db.commit()
    db.refresh(subject)
    return subject


@router.delete("/subjects/{subject_id}", status_code=204, dependencies=write)
def delete_subject(subject_id: uuid.UUID, user: CurrentUser, db: DbSession):
    subject = owned_subject(db, user, subject_id)
    # Keep the student's scheduled tasks; they just lose their subject label.
    topic_ids = [t.id for t in subject.topics]
    db.execute(update(StudyTask).where(StudyTask.subject_id == subject.id).values(subject_id=None, topic_id=None))
    if topic_ids:
        db.execute(update(StudyTask).where(StudyTask.topic_id.in_(topic_ids)).values(topic_id=None))
    # Notes and mistakes are the student's own writing: keep them, just unlink.
    for model in (Note, Mistake):
        db.execute(update(model).where(model.subject_id == subject.id).values(subject_id=None, topic_id=None))
    db.delete(subject)
    db.commit()


# ── Chapters ──────────────────────────────────────────────────────


@router.post("/subjects/{subject_id}/chapters", response_model=ChapterOut, status_code=201, dependencies=write)
def create_chapter(subject_id: uuid.UUID, body: ChapterIn, user: CurrentUser, db: DbSession):
    subject = owned_subject(db, user, subject_id)
    last = db.scalar(select(func.max(Chapter.order_index)).where(Chapter.subject_id == subject.id))
    chapter = Chapter(subject_id=subject.id, title=body.title, order_index=(last + 1) if last is not None else 0)
    db.add(chapter)
    db.commit()
    db.refresh(chapter)
    return chapter


@router.patch("/chapters/{chapter_id}", response_model=ChapterOut, dependencies=write)
def update_chapter(chapter_id: uuid.UUID, body: ChapterUpdate, user: CurrentUser, db: DbSession):
    chapter = owned_chapter(db, user, chapter_id)
    for field, value in body.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(chapter, field, value)
    db.commit()
    db.refresh(chapter)
    return chapter


@router.delete("/chapters/{chapter_id}", status_code=204, dependencies=write)
def delete_chapter(chapter_id: uuid.UUID, user: CurrentUser, db: DbSession):
    chapter = owned_chapter(db, user, chapter_id)
    # Deleting a chapter never deletes study material: its topics become ungrouped.
    db.execute(update(Topic).where(Topic.chapter_id == chapter.id).values(chapter_id=None))
    db.delete(chapter)
    db.commit()


# ── Topics ────────────────────────────────────────────────────────


@router.post("/subjects/{subject_id}/topics", response_model=TopicOut, status_code=201, dependencies=write)
def create_topic(subject_id: uuid.UUID, body: TopicIn, user: CurrentUser, db: DbSession):
    subject = owned_subject(db, user, subject_id)
    check_chapter(db, subject.id, body.chapter_id)
    last = db.scalar(select(func.max(Topic.order_index)).where(Topic.subject_id == subject.id))
    topic = Topic(subject_id=subject.id, order_index=(last + 1) if last is not None else 0, **body.model_dump())
    db.add(topic)
    db.commit()
    db.refresh(topic)
    return topic


@router.patch("/topics/{topic_id}", response_model=TopicOut, dependencies=write)
def update_topic(topic_id: uuid.UUID, body: TopicUpdate, user: CurrentUser, db: DbSession):
    topic = owned_topic(db, user, topic_id)
    changes = body.model_dump(exclude_unset=True)
    if "chapter_id" in changes:
        check_chapter(db, topic.subject_id, changes["chapter_id"])
    for field, value in changes.items():
        if value is None and field not in ("estimated_minutes", "chapter_id"):
            continue
        setattr(topic, field, value)
    db.commit()
    db.refresh(topic)
    return topic


@router.delete("/topics/{topic_id}", status_code=204, dependencies=write)
def delete_topic(topic_id: uuid.UUID, user: CurrentUser, db: DbSession):
    topic = owned_topic(db, user, topic_id)
    db.execute(update(StudyTask).where(StudyTask.topic_id == topic.id).values(topic_id=None))
    for model in (Note, Mistake):
        db.execute(update(model).where(model.topic_id == topic.id).values(topic_id=None))
    db.delete(topic)
    db.commit()


class ReorderIn(BaseModel):
    topic_ids: list[uuid.UUID] = Field(max_length=500)


@router.put("/subjects/{subject_id}/topics/order", response_model=list[TopicOut], dependencies=write)
def reorder_topics(subject_id: uuid.UUID, body: ReorderIn, user: CurrentUser, db: DbSession):
    subject = owned_subject(db, user, subject_id)
    topics = {t.id: t for t in subject.topics}
    if set(body.topic_ids) != set(topics) or len(body.topic_ids) != len(topics):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Send every topic of this subject exactly once")
    for index, tid in enumerate(body.topic_ids):
        topics[tid].order_index = index
    db.commit()
    return [topics[tid] for tid in body.topic_ids]


# ── Roadmap: week goals, all tasks, reset ─────────────────────────


@router.put("/planners/{planner_id}/weeks/{week_number}", response_model=WeekOut, dependencies=write)
def save_week(planner_id: uuid.UUID, week_number: int, body: WeekIn, user: CurrentUser, db: DbSession):
    planner = owned_planner(db, user, planner_id)
    if not 1 <= week_number <= week_count(planner):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"This planner has weeks 1 to {week_count(planner)}")
    week = db.scalar(select(PlannerWeek).where(PlannerWeek.planner_id == planner.id, PlannerWeek.week_number == week_number))
    if not week:
        week = PlannerWeek(planner_id=planner.id, week_number=week_number)
        db.add(week)
    week.title = body.title.strip()
    week.goal = body.goal.strip()
    db.commit()
    db.refresh(week)
    return week


MAX_PLANNER_TASKS = 5000


@router.get("/planners/{planner_id}/tasks", response_model=list[TaskDetail])
def planner_tasks(planner_id: uuid.UUID, user: CurrentUser, db: DbSession):
    """Every task in one planner, for the roadmap view (the calendar uses date ranges)."""
    planner = owned_planner(db, user, planner_id)
    tasks = db.scalars(
        select(StudyTask)
        .where(StudyTask.planner_id == planner.id)
        .options(selectinload(StudyTask.planner), selectinload(StudyTask.subject), selectinload(StudyTask.topic))
        .order_by(StudyTask.scheduled_date, StudyTask.start_time.is_(None), StudyTask.start_time, StudyTask.created_at)
        .limit(MAX_PLANNER_TASKS)
    ).all()
    return [task_detail(t) for t in tasks]


class ResetIn(BaseModel):
    tasks: bool = True
    topics: bool = True


@router.post("/planners/{planner_id}/reset-progress", dependencies=write)
def reset_progress(planner_id: uuid.UUID, body: ResetIn, user: CurrentUser, db: DbSession):
    """Untick everything in one planner (tasks back to pending, topics to not started). Keeps all content."""
    planner = owned_planner(db, user, planner_id)
    tasks = topics = 0
    if body.tasks:
        tasks = db.execute(
            update(StudyTask).where(StudyTask.planner_id == planner.id, StudyTask.status != "pending").values(status="pending", completed_at=None)
        ).rowcount
    if body.topics:
        subject_ids = select(Subject.id).where(Subject.planner_id == planner.id).scalar_subquery()
        topics = db.execute(
            update(Topic).where(Topic.subject_id.in_(subject_ids), Topic.status != "not_started").values(status="not_started")
        ).rowcount
    db.commit()
    return {"tasks_reset": tasks, "topics_reset": topics}
