"""Focus-session clock and summaries.

Recorded time is honest but bounded: a countdown can run at most 10 minutes past its target, and a
stopwatch at most 4 hours, so a timer someone forgot to stop can't inflate their study hours.
"""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from app.models import StudySession

OVERRUN_SECONDS = 10 * 60
MAX_STOPWATCH_SECONDS = 4 * 3600
MIN_SAVED_SECONDS = 30  # shorter than this is a mis-tap, not a session


def now() -> datetime:
    return datetime.now(UTC)


def aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)  # SQLite drops tzinfo; values are always UTC


def cap_seconds(s: StudySession) -> int:
    return (s.planned_minutes or 0) * 60 + OVERRUN_SECONDS if s.mode == "countdown" else MAX_STOPWATCH_SECONDS


def elapsed_seconds(s: StudySession, at: datetime) -> int:
    """Raw time so far (not capped): what the on-screen clock shows."""
    total = s.accumulated_seconds
    if s.status == "running" and s.last_resumed_at:
        total += max(0, int((at - aware(s.last_resumed_at)).total_seconds()))
    return total


def credited_seconds(s: StudySession, at: datetime) -> int:
    return min(elapsed_seconds(s, at), cap_seconds(s))


def pause(s: StudySession, at: datetime) -> None:
    s.accumulated_seconds = credited_seconds(s, at)
    s.last_resumed_at = None
    s.status = "paused"


def resume(s: StudySession, at: datetime) -> None:
    s.last_resumed_at = at
    s.status = "running"


def finish(s: StudySession, at: datetime) -> None:
    s.accumulated_seconds = credited_seconds(s, at)
    s.last_resumed_at = None
    s.status = "finished"
    s.ended_at = at


def streak(days_with_focus: set, today) -> int:
    day = today if today in days_with_focus else today - timedelta(days=1)  # today isn't over yet
    n = 0
    while day in days_with_focus:
        n += 1
        day -= timedelta(days=1)
    return n


def local_date(dt: datetime, tz: ZoneInfo):
    return aware(dt).astimezone(tz).date()
