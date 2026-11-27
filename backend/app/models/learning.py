import uuid
from datetime import date, datetime, time

from sqlalchemy import JSON, Boolean, Date, DateTime, ForeignKey, Integer, String, Text, Time, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.models.mixins import IdMixin, TimestampMixin

NOTE_KINDS = ("note", "revision", "reflection")
MISTAKE_STATUSES = ("new", "reviewing", "mastered")


class Note(IdMixin, TimestampMixin, Base):
    __tablename__ = "notes"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    planner_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("planners.id", ondelete="SET NULL"), index=True)
    subject_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("subjects.id", ondelete="SET NULL"), index=True)
    topic_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("topics.id", ondelete="SET NULL"))
    kind: Mapped[str] = mapped_column(String(12), default="note")
    title: Mapped[str] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(Text, default="")
    pinned: Mapped[bool] = mapped_column(Boolean, default=False)


class Mistake(IdMixin, TimestampMixin, Base):
    """One wrong answer, kept with structured fields so it can be reviewed and counted."""

    __tablename__ = "mistakes"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    planner_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("planners.id", ondelete="SET NULL"), index=True)
    subject_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("subjects.id", ondelete="SET NULL"), index=True)
    topic_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("topics.id", ondelete="SET NULL"), index=True)
    question: Mapped[str] = mapped_column(Text)
    my_answer: Mapped[str | None] = mapped_column(Text)
    correct_explanation: Mapped[str] = mapped_column(Text, default="")
    source: Mapped[str | None] = mapped_column(String(120))  # e.g. "Mock test 2", "Textbook ex. 4.3"
    review_status: Mapped[str] = mapped_column(String(12), default="new")
    review_count: Mapped[int] = mapped_column(Integer, default=0)
    last_reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class WeeklyReview(IdMixin, TimestampMixin, Base):
    __tablename__ = "weekly_reviews"
    __table_args__ = (UniqueConstraint("user_id", "planner_id", "week_start", name="uq_weekly_review_week"),)

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    planner_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("planners.id", ondelete="CASCADE"), index=True)
    week_start: Mapped[date] = mapped_column(Date)  # Monday of the reviewed week
    # Structured, not free text: ids of topics the student marked as weak.
    weak_topic_ids: Mapped[list] = mapped_column(JSON, default=list)
    went_well: Mapped[str] = mapped_column(Text, default="")
    next_week_priorities: Mapped[str] = mapped_column(Text, default="")
    rating: Mapped[int | None] = mapped_column(Integer)  # 1-5, how the week felt
    confusing: Mapped[str] = mapped_column(Text, default="", server_default="")  # "What is still confusing?"
    # What the student says they actually studied; None means "use the completed tasks".
    actual_minutes: Mapped[int | None] = mapped_column(Integer)
    # Snapshot taken when saved, so later edits to tasks don't rewrite history.
    planned_minutes: Mapped[int] = mapped_column(Integer, default=0)
    completed_minutes: Mapped[int] = mapped_column(Integer, default=0)
    tasks_planned: Mapped[int] = mapped_column(Integer, default=0)
    tasks_completed: Mapped[int] = mapped_column(Integer, default=0)


class Feedback(IdMixin, TimestampMixin, Base):
    """Beta feedback. Kept (anonymised) if the student later deletes their account."""

    __tablename__ = "feedback"

    user_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"), index=True)
    kind: Mapped[str] = mapped_column(String(12), default="idea")  # bug | idea | other
    message: Mapped[str] = mapped_column(Text)
    page: Mapped[str | None] = mapped_column(String(200))
    contact_ok: Mapped[bool] = mapped_column(Boolean, default=False)


ROUTINE_DAY_TYPES = ("weekday", "saturday", "sunday")


class RoutineBlock(IdMixin, TimestampMixin, Base):
    """One block of the student's daily routine, e.g. weekday 19:30-20:15 "Study block 1"."""

    __tablename__ = "routine_blocks"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day_type: Mapped[str] = mapped_column(String(10), default="weekday")
    start_time: Mapped[time | None] = mapped_column(Time)
    end_time: Mapped[time | None] = mapped_column(Time)
    title: Mapped[str] = mapped_column(String(120))
    details: Mapped[str] = mapped_column(Text, default="")
    order_index: Mapped[int] = mapped_column(Integer, default=0)
