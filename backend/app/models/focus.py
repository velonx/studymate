import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.models.mixins import IdMixin, TimestampMixin

SESSION_MODES = ("countdown", "stopwatch")


class StudySession(IdMixin, TimestampMixin, Base):
    """One focus session. The server keeps the clock, so a reload or another device shows the same time.

    Time is `accumulated_seconds` (finished stretches) plus, while running, now - `last_resumed_at`.
    """

    __tablename__ = "study_sessions"
    __table_args__ = (
        # A student can have only one unfinished session; the database enforces it even under a race.
        Index("uq_one_active_focus", "user_id", unique=True, sqlite_where=text("ended_at IS NULL"), postgresql_where=text("ended_at IS NULL")),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    planner_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("planners.id", ondelete="SET NULL"), index=True)
    subject_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("subjects.id", ondelete="SET NULL"), index=True)
    topic_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("topics.id", ondelete="SET NULL"))
    task_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("study_tasks.id", ondelete="SET NULL"))
    label: Mapped[str | None] = mapped_column(String(200))
    mode: Mapped[str] = mapped_column(String(10), default="stopwatch")  # countdown | stopwatch
    planned_minutes: Mapped[int | None] = mapped_column(Integer)  # countdown target
    status: Mapped[str] = mapped_column(String(10), default="running")  # running | paused | finished
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_resumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # set only while running
    accumulated_seconds: Mapped[int] = mapped_column(Integer, default=0)  # the recorded study time once finished
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
