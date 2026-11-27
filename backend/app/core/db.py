from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

_url = get_settings().database_url
_settings = get_settings()
_sqlite = _url.startswith("sqlite")
if _sqlite:
    _engine_args: dict = {"connect_args": {"check_same_thread": False}}
elif _settings.is_serverless:
    # Each invocation is short-lived: open a connection per use through the host's pooler (Supabase's
    # transaction pooler, port 6543), which can't keep server-side prepared statements.
    _engine_args = {"poolclass": NullPool, "connect_args": {"prepare_threshold": None}}
else:
    # Hosted PostgreSQL (e.g. Supabase's free pooler) allows only a handful of connections:
    # keep ours small, and retire them before a proxy silently drops idle ones.
    _engine_args = {"pool_size": 5, "max_overflow": 5, "pool_recycle": 1800}
engine = create_engine(_url, pool_pre_ping=not _settings.is_serverless, **_engine_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
