import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.models import Planner, StudyTask
from app.schemas.dashboard import DashboardSummary
from app.services.dashboard import build_summary

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard/summary", response_model=DashboardSummary)
def summary(user: CurrentUser, db: DbSession):
    return build_summary(db, user)


class CompleteIn(BaseModel):
    completed: bool = True


@router.patch("/tasks/{task_id}/complete", status_code=204, dependencies=[Depends(csrf_protect)])
def complete_task(task_id: uuid.UUID, body: CompleteIn, user: CurrentUser, db: DbSession):
    # Ownership is enforced through the planner join, never trusted from the client.
    task = db.scalar(
        select(StudyTask).join(Planner).where(StudyTask.id == task_id, Planner.user_id == user.id, Planner.deleted_at.is_(None))
    )
    if not task:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Task not found")
    task.status = "completed" if body.completed else "pending"
    task.completed_at = datetime.now(UTC) if body.completed else None
    db.commit()
