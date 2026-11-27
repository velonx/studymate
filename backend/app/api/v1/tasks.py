import uuid
from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.models import Planner, StudyTask
from app.schemas.planner import TaskDetail, TaskIn, TaskUpdate
from app.services.planners import owned_planner, owned_task, resolve_links, task_detail

router = APIRouter(tags=["tasks"])
write = [Depends(csrf_protect)]
MAX_RANGE_DAYS = 62


def _check_in_range(planner: Planner, day: date) -> None:
    if not planner.start_date <= day <= planner.end_date:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Pick a date between {planner.start_date:%d %b %Y} and {planner.end_date:%d %b %Y} for this planner",
        )


@router.get("/tasks", response_model=list[TaskDetail])
def list_tasks(
    user: CurrentUser,
    db: DbSession,
    start: date,
    end: date,
    planner_id: uuid.UUID | None = Query(default=None),
):
    if end < start or end - start > timedelta(days=MAX_RANGE_DAYS):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Choose a range of at most {MAX_RANGE_DAYS} days")
    query = (
        select(StudyTask)
        .join(Planner)
        .where(
            Planner.user_id == user.id,
            Planner.deleted_at.is_(None),
            Planner.status.in_(("active", "draft")),
            StudyTask.scheduled_date.between(start, end),
        )
        .options(selectinload(StudyTask.planner), selectinload(StudyTask.subject), selectinload(StudyTask.topic))
        .order_by(StudyTask.scheduled_date, StudyTask.start_time.is_(None), StudyTask.start_time, StudyTask.created_at)
    )
    if planner_id:
        query = query.where(StudyTask.planner_id == planner_id)
    return [task_detail(t) for t in db.scalars(query)]


@router.post("/tasks", response_model=TaskDetail, status_code=201, dependencies=write)
def create_task(body: TaskIn, user: CurrentUser, db: DbSession):
    planner = owned_planner(db, user, body.planner_id)
    _check_in_range(planner, body.scheduled_date)
    subject_id, topic_id = resolve_links(db, planner.id, body.subject_id, body.topic_id)
    task = StudyTask(**body.model_dump(exclude={"subject_id", "topic_id"}), subject_id=subject_id, topic_id=topic_id)
    db.add(task)
    db.commit()
    db.refresh(task)
    return task_detail(task)


@router.patch("/tasks/{task_id}", response_model=TaskDetail, dependencies=write)
def update_task(task_id: uuid.UUID, body: TaskUpdate, user: CurrentUser, db: DbSession):
    task = owned_task(db, user, task_id)
    changes = body.model_dump(exclude_unset=True)
    for field in ("title", "scheduled_date", "duration_minutes", "priority", "status"):
        if field in changes and changes[field] is None:
            del changes[field]
    if "scheduled_date" in changes:
        _check_in_range(task.planner, changes["scheduled_date"])
    if "subject_id" in changes or "topic_id" in changes:
        subject_id = changes.get("subject_id", task.subject_id)
        # Changing the subject without naming a topic clears the old topic.
        topic_id = changes.get("topic_id", None if "subject_id" in changes else task.topic_id)
        changes["subject_id"], changes["topic_id"] = resolve_links(db, task.planner_id, subject_id, topic_id)
    if "status" in changes and changes["status"] != task.status:
        task.completed_at = datetime.now(UTC) if changes["status"] == "completed" else None
    for field, value in changes.items():
        setattr(task, field, value)
    db.commit()
    db.refresh(task)
    return task_detail(task)


@router.delete("/tasks/{task_id}", status_code=204, dependencies=write)
def delete_task(task_id: uuid.UUID, user: CurrentUser, db: DbSession):
    db.delete(owned_task(db, user, task_id))
    db.commit()
