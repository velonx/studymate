import hmac
from typing import Literal
from zoneinfo import available_timezones

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select, update

from app.api.deps import ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE, CurrentUser, DbSession, csrf_protect
from app.core.rate_limit import RateLimiter
from app.core.security import verify_password
from app.models import (
    Chapter, Feedback, PushSubscription, StudySession, Mistake, Note, PlanProposal, Planner, PlannerTemplate, PlannerWeek, Profile, RoutineBlock, StudyTask, Subject, Topic, User,
    UserPreferences, WeeklyReview,
)
from app.schemas.auth import DeleteAccountIn, MeOut, PreferencesUpdate, ProfileUpdate
from app.services.users import to_me

router = APIRouter(tags=["account"], dependencies=[Depends(csrf_protect)])


@router.patch("/profile", response_model=MeOut)
def update_profile(body: ProfileUpdate, user: CurrentUser, db: DbSession):
    data = body.model_dump(exclude_unset=True)
    if "timezone" in data and data["timezone"] not in available_timezones():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Unknown timezone")
    for key, value in data.items():
        setattr(user.profile, key, value)
    db.commit()
    return to_me(user)


@router.patch("/preferences", response_model=MeOut)
def update_preferences(body: PreferencesUpdate, user: CurrentUser, db: DbSession):
    data = body.model_dump(exclude_unset=True)
    if "weekly_holidays" in data:
        data["weekly_holidays"] = ",".join(data["weekly_holidays"])
    for key, value in data.items():
        setattr(user.preferences, key, value)
    db.commit()
    return to_me(user)


@router.delete("/account", status_code=204)
def delete_account(body: DeleteAccountIn, user: CurrentUser, response: Response, db: DbSession):
    """Permanently delete the student and everything they own. Requires re-confirmation."""
    if user.password_hash:
        if not body.password or not verify_password(body.password, user.password_hash):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "That password isn't right")
    elif not hmac.compare_digest((body.confirm_email or "").strip().lower(), user.email):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Type your email address exactly to confirm")

    # Explicit, ordered deletes so this never depends on the database enforcing cascades.
    planner_ids = select(Planner.id).where(Planner.user_id == user.id).scalar_subquery()
    subject_ids = select(Subject.id).where(Subject.planner_id.in_(planner_ids)).scalar_subquery()
    db.execute(delete(StudyTask).where(StudyTask.planner_id.in_(planner_ids)))
    db.execute(delete(PlannerWeek).where(PlannerWeek.planner_id.in_(planner_ids)))
    db.execute(delete(Topic).where(Topic.subject_id.in_(subject_ids)))
    db.execute(delete(Chapter).where(Chapter.subject_id.in_(subject_ids)))
    db.execute(delete(Subject).where(Subject.planner_id.in_(planner_ids)))
    for model in (Note, Mistake, WeeklyReview, PlanProposal, RoutineBlock, PlannerTemplate, PushSubscription, StudySession):
        db.execute(delete(model).where(model.user_id == user.id))
    db.execute(delete(Planner).where(Planner.user_id == user.id))
    db.execute(update(Feedback).where(Feedback.user_id == user.id).values(user_id=None))
    db.execute(delete(Profile).where(Profile.user_id == user.id))
    db.execute(delete(UserPreferences).where(UserPreferences.user_id == user.id))
    db.execute(delete(User).where(User.id == user.id))
    db.commit()
    response.delete_cookie(ACCESS_COOKIE, path="/")
    response.delete_cookie(REFRESH_COOKIE, path="/api/v1/auth")
    response.delete_cookie(CSRF_COOKIE, path="/")


feedback_limiter = RateLimiter(limit=10, window_seconds=3600)


class FeedbackIn(BaseModel):
    kind: Literal["bug", "idea", "other"] = "idea"
    message: str = Field(min_length=3, max_length=4000)
    page: str | None = Field(default=None, max_length=200)
    contact_ok: bool = False


@router.post("/feedback", status_code=201, dependencies=[Depends(feedback_limiter)])
def send_feedback(body: FeedbackIn, user: CurrentUser, db: DbSession):
    db.add(Feedback(user_id=user.id, **body.model_dump()))
    db.commit()
    return {"ok": True}
