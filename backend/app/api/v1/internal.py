"""Endpoints for the platform's scheduler, not for students. Off unless CRON_SECRET is set."""

import hmac
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, status

from app.api.deps import DbSession
from app.core.config import get_settings
from app.core.rate_limit import RateLimiter, prune_hits
from app.services import reminders

router = APIRouter(prefix="/internal", tags=["internal"], include_in_schema=False)
guess_limiter = RateLimiter(limit=30, window_seconds=60)  # slows guessing the secret


def require_secret(authorization: Annotated[str | None, Header()] = None) -> None:
    secret = get_settings().cron_secret
    if not secret:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not Found")  # looks like the route doesn't exist
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(supplied.encode(), secret.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Unauthorized")


# GET and POST: some schedulers (e.g. Vercel Cron) can only send GET. Authenticated by the secret, not cookies.
@router.api_route("/reminders/run", methods=["GET", "POST"], dependencies=[Depends(guess_limiter), Depends(require_secret)])
def run_reminders(db: DbSession):
    """Send any reminders that are due, and tidy old rate-limit records. Safe to call as often as every minute."""
    enabled = reminders.push_enabled()
    sent = reminders.send_due_reminders(db, sender=reminders.send_web_push) if enabled else 0
    return {"ok": True, "reminders_enabled": enabled, "sent": sent, "pruned": prune_hits(db), "ran_at": datetime.now(UTC).isoformat()}
