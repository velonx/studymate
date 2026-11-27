"""Task reminders over Web Push.

`send_due_reminders` runs once a minute (see `reminder_loop`). A reminder is due when a pending
task has a start time and "now" falls inside [start - lead, start + GRACE]. The task is marked
reminded *before* sending, so two workers (or a crash) can't send the same reminder twice.
"""

import asyncio
import json
import logging
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import Planner, Profile, PushSubscription, StudyTask, UserPreferences

log = logging.getLogger("studymate.reminders")

GRACE = timedelta(minutes=5)  # a reminder this late is still useful; older ones are skipped
# The server POSTs to whatever endpoint a client registers, so only real push services are allowed.
PUSH_HOSTS = (
    "fcm.googleapis.com",
    "push.services.mozilla.com",
    "notify.windows.com",
    "push.apple.com",
)

Sender = Callable[[PushSubscription, dict], bool]  # returns False when the subscription is gone


def push_enabled() -> bool:
    s = get_settings()
    return bool(s.vapid_private_key and s.vapid_public_key)


def valid_endpoint(url: str) -> bool:
    try:
        parts = urlparse(url)
    except ValueError:
        return False
    host = (parts.hostname or "").lower()
    return parts.scheme == "https" and any(host == h or host.endswith("." + h) for h in PUSH_HOSTS)


def send_web_push(sub: PushSubscription, payload: dict) -> bool:
    from pywebpush import WebPushException, webpush

    s = get_settings()
    try:
        webpush(
            subscription_info={"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
            data=json.dumps(payload),
            vapid_private_key=s.vapid_private_key,
            vapid_claims={"sub": s.vapid_subject},
            ttl=600,
            timeout=10,
        )
        return True
    except WebPushException as e:
        status = getattr(e.response, "status_code", None)
        if status in (404, 410):
            return False
        log.warning("push failed (%s): %s", status, e)
        return True
    except Exception as e:  # network trouble must not stop the loop
        log.warning("push error: %s", e)
        return True


def reminder_payload(task: StudyTask, minutes: int) -> dict:
    when = "now" if minutes <= 0 else f"in {minutes} min"
    return {
        "title": f"Study {when}: {task.title}",
        "body": f"{task.start_time:%H:%M} · {task.duration_minutes} min" + (f" · {task.subject.name}" if task.subject else ""),
        "tag": f"task-{task.id}",
        "url": "/dashboard",
    }


def notify_user(db: Session, user_id, payload: dict, sender: Sender) -> int:
    """Push to every device of one student; forget devices the push service says are gone."""
    sent = 0
    for sub in db.scalars(select(PushSubscription).where(PushSubscription.user_id == user_id)).all():
        if sender(sub, payload):
            sent += 1
        else:
            db.delete(sub)
    db.commit()
    return sent


def send_due_reminders(db: Session, now: datetime | None = None, sender: Sender = send_web_push) -> int:
    now = now or datetime.now(UTC)
    rows = db.execute(
        select(StudyTask, Planner.user_id, Profile.timezone, UserPreferences.reminder_lead_minutes)
        .join(Planner, StudyTask.planner_id == Planner.id)
        .join(Profile, Profile.user_id == Planner.user_id)
        .join(UserPreferences, UserPreferences.user_id == Planner.user_id)
        .where(
            StudyTask.status == "pending",
            StudyTask.start_time.is_not(None),
            StudyTask.scheduled_date.between((now - timedelta(days=1)).date(), (now + timedelta(days=1)).date()),
            Planner.deleted_at.is_(None),
            Planner.status.in_(("active", "draft")),
            UserPreferences.notifications_enabled.is_(True),
            Planner.user_id.in_(select(PushSubscription.user_id)),
        )
    ).all()

    due: list[tuple[StudyTask, object, int]] = []
    for task, user_id, tz, lead in rows:
        start = datetime.combine(task.scheduled_date, task.start_time, tzinfo=ZoneInfo(tz))
        key = f"{task.scheduled_date.isoformat()}T{task.start_time:%H:%M}"
        if task.reminded_for == key or not (start - timedelta(minutes=lead) <= now <= start + GRACE):
            continue
        task.reminded_for = key
        due.append((task, user_id, max(0, round((start - now).total_seconds() / 60))))
    db.commit()  # mark first, send after: at most once

    sent = 0
    for task, user_id, minutes in due:
        sent += notify_user(db, user_id, reminder_payload(task, minutes), sender)
    return sent


async def reminder_loop(interval: float = 60.0) -> None:
    def run() -> None:
        with SessionLocal() as db:
            send_due_reminders(db)

    while True:
        try:
            await asyncio.to_thread(run)
        except Exception:
            log.exception("reminder run failed")
        await asyncio.sleep(interval)
