"""Small sliding-window rate limiter.

By default hits are counted in process memory. When running serverless (many short-lived copies of the
API, so memory can't be trusted) they are counted in the database instead, so the limits hold across
copies. Keys are hashed before they are stored: they contain email addresses and IPs.
"""
import hashlib
import hmac
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, Request, status
from sqlalchemy import delete, func, select

from app.core.config import get_settings

KEEP_HITS_FOR = timedelta(hours=2)  # longer than the longest window (1 hour)


def _default_session():
    from app.core.db import SessionLocal  # imported late: the engine is created on import

    return SessionLocal()


# Tests point this at their in-memory database.
session_factory = _default_session


def client_ip(request: Request) -> str:
    """The visitor's address. Behind a serverless platform request.client is the platform's own proxy, so
    everyone would share one bucket; use the address the platform reports instead."""
    if get_settings().is_serverless:
        forwarded = request.headers.get("x-vercel-forwarded-for") or request.headers.get("x-forwarded-for", "")
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    return request.client.host if request.client else "unknown"


def _shared() -> bool:
    s = get_settings()
    return s.is_serverless or s.rate_limit_store == "db"


def _digest(key: str) -> str:
    return hmac.new(get_settings().secret_key.encode(), key.encode(), hashlib.sha256).hexdigest()


def prune_hits(db) -> int:
    """Forget hits older than any window. Called from the scheduled job."""
    from app.models import RateLimitHit

    return db.execute(delete(RateLimitHit).where(RateLimitHit.hit_at < datetime.now(UTC) - KEEP_HITS_FOR)).rowcount or 0


class RateLimiter:
    def __init__(self, limit: int, window_seconds: int):
        self.limit = limit
        self.window = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def __call__(self, request: Request) -> None:
        # Behind a reverse proxy, run uvicorn with --proxy-headers so client.host is the
        # student's address, not the proxy's (otherwise everyone shares one bucket).
        self.hit(f"{request.url.path}:{client_ip(request)}")

    def hit(self, key: str) -> None:
        if _shared():
            return self._hit_shared(key)
        now = time.monotonic()
        hits = self._hits[key]
        while hits and now - hits[0] > self.window:
            hits.popleft()
        if len(hits) >= self.limit:
            raise self._too_many()
        hits.append(now)
        if len(self._hits) > 10_000:  # drop idle keys so memory can't grow without bound
            for k in [k for k, v in self._hits.items() if not v or now - v[-1] > self.window]:
                del self._hits[k]

    def _hit_shared(self, key: str) -> None:
        from app.models import RateLimitHit

        digest, now = _digest(key), datetime.now(UTC)
        cutoff = now - timedelta(seconds=self.window)
        with session_factory() as db:
            db.execute(delete(RateLimitHit).where(RateLimitHit.key == digest, RateLimitHit.hit_at < cutoff))
            used = db.scalar(select(func.count()).select_from(RateLimitHit).where(RateLimitHit.key == digest)) or 0
            if used >= self.limit:
                db.commit()
                raise self._too_many()
            db.add(RateLimitHit(key=digest, hit_at=now))
            db.commit()

    @staticmethod
    def _too_many() -> HTTPException:
        return HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many attempts. Please wait a minute and try again.")


auth_limiter = RateLimiter(limit=10, window_seconds=60)
# Per account, across all addresses: slows password guessing spread over many IPs.
account_limiter = RateLimiter(limit=20, window_seconds=15 * 60)
