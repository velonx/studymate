"""Reminder notifications: register this device for Web Push, send a test."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.core.config import get_settings
from app.core.rate_limit import RateLimiter
from app.models import PushSubscription
from app.services.reminders import notify_user, push_enabled, send_web_push, valid_endpoint

router = APIRouter(prefix="/notifications", tags=["notifications"])
write = [Depends(csrf_protect)]
test_limiter = RateLimiter(limit=5, window_seconds=600)
MAX_DEVICES = 10


class PushConfig(BaseModel):
    enabled: bool
    public_key: str | None


class Keys(BaseModel):
    p256dh: str = Field(min_length=10, max_length=128)
    auth: str = Field(min_length=4, max_length=64)


class SubscribeIn(BaseModel):
    endpoint: str = Field(max_length=1000)
    keys: Keys


class UnsubscribeIn(BaseModel):
    endpoint: str = Field(max_length=1000)


@router.get("/config", response_model=PushConfig)
def config(user: CurrentUser):
    on = push_enabled()
    return PushConfig(enabled=on, public_key=get_settings().vapid_public_key if on else None)


@router.post("/subscribe", status_code=204, dependencies=write)
def subscribe(body: SubscribeIn, user: CurrentUser, db: DbSession):
    if not push_enabled():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Reminders aren't switched on for this server yet.")
    if not valid_endpoint(body.endpoint):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "That notification address isn't supported.")
    existing = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint))
    if existing:  # same device, maybe a different student signed in: it belongs to whoever registered last
        existing.user_id, existing.p256dh, existing.auth = user.id, body.keys.p256dh, body.keys.auth
    else:
        count = db.scalar(select(func.count()).select_from(PushSubscription).where(PushSubscription.user_id == user.id)) or 0
        if count >= MAX_DEVICES:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"You can get reminders on up to {MAX_DEVICES} devices. Turn one off first.")
        db.add(PushSubscription(user_id=user.id, endpoint=body.endpoint, p256dh=body.keys.p256dh, auth=body.keys.auth))
    db.commit()


@router.post("/unsubscribe", status_code=204, dependencies=write)
def unsubscribe(body: UnsubscribeIn, user: CurrentUser, db: DbSession):
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint, PushSubscription.user_id == user.id))
    if sub:
        db.delete(sub)
        db.commit()


@router.post("/test", dependencies=[*write, Depends(test_limiter)])
def test(user: CurrentUser, db: DbSession):
    if not push_enabled():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Reminders aren't switched on for this server yet.")
    sent = notify_user(db, user.id, {"title": "StudyMate reminders are on", "body": "You'll get a nudge before each timed task.", "tag": "test", "url": "/settings"}, send_web_push)
    return {"sent": sent}
