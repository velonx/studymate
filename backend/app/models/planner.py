import uuid
from datetime import date, datetime, time
from decimal import Decimal

from sqlalchemy import JSON, Date, DateTime, ForeignKey, Integer, Numeric, String, Text, Time, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.models.mixins import IdMixin, TimestampMixin

# Enum-like columns are stored as short strings and validated in the API schemas,
# which keeps migrations simple across SQLite (dev) and PostgreSQL (prod).
PLANNER_TYPES = ("exam", "semester", "skill_learning", "personal")
GENERATION_METHODS = ("ai", "manual")
PLANNER_STATUSES = ("draft", "active", "completed", "archived")
PRIORITIES = ("low", "medium", "high")
TASK_STATUSES = ("pending", "completed", "skipped")
TOPIC_STATUSES = ("not_started", "in_progress", "completed")


class Planner(IdMixin, TimestampMixin, Base):
    __tablename__ = "planners"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str | None] = mapped_column(Text)
    planner_type: Mapped[str] = mapped_column(String(20), default="personal")
    generation_method: Mapped[str] = mapped_column(String(10), default="manual")
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    exam_date: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(12), default="active")
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # The student's own rules for this plan, one per line ("Protect sleep", "Revise after 1, 3, 7 days").
    study_rules: Mapped[str] = mapped_column(Text, default="", server_default="")
    weekly_hours_target: Mapped[int | None] = mapped_column(Integer)

    subjects: Mapped[list["Subject"]] = relationship(back_populates="planner", cascade="all, delete-orphan")


class Subject(IdMixin, TimestampMixin, Base):
    __tablename__ = "subjects"

    planner_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("planners.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(Text)
    priority: Mapped[str] = mapped_column(String(10), default="medium")
    difficulty: Mapped[str] = mapped_column(String(10), default="medium")
    color: Mapped[str] = mapped_column(String(9), default="#FFD66B")
    target_hours: Mapped[Decimal | None] = mapped_column(Numeric(6, 1))

    planner: Mapped[Planner] = relationship(back_populates="subjects")
    topics: Mapped[list["Topic"]] = relationship(back_populates="subject", cascade="all, delete-orphan", order_by="Topic.order_index")
    chapters: Mapped[list["Chapter"]] = relationship(back_populates="subject", cascade="all, delete-orphan", order_by="Chapter.order_index")


class Chapter(IdMixin, TimestampMixin, Base):
    """Optional grouping of a subject's topics (e.g. "Unit 2: Memory"). Topics without one are ungrouped."""

    __tablename__ = "chapters"

    subject_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("subjects.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    order_index: Mapped[int] = mapped_column(Integer, default=0)

    subject: Mapped[Subject] = relationship(back_populates="chapters")


class Topic(IdMixin, TimestampMixin, Base):
    __tablename__ = "topics"

    subject_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("subjects.id", ondelete="CASCADE"), index=True)
    chapter_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("chapters.id", ondelete="SET NULL"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    order_index: Mapped[int] = mapped_column(Integer, default=0)
    estimated_minutes: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(12), default="not_started")

    subject: Mapped[Subject] = relationship(back_populates="topics")


class StudyTask(IdMixin, TimestampMixin, Base):
    __tablename__ = "study_tasks"

    planner_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("planners.id", ondelete="CASCADE"), index=True)
    subject_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("subjects.id", ondelete="SET NULL"), index=True)
    topic_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("topics.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    scheduled_date: Mapped[date] = mapped_column(Date, index=True)
    start_time: Mapped[time | None] = mapped_column(Time)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=30)
    priority: Mapped[str] = mapped_column(String(10), default="medium")
    status: Mapped[str] = mapped_column(String(12), default="pending")
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # The date+time we last sent a reminder for. Rescheduling changes the key, so it reminds again.
    reminded_for: Mapped[str | None] = mapped_column(String(24))

    planner: Mapped[Planner] = relationship()
    subject: Mapped[Subject | None] = relationship()
    topic: Mapped[Topic | None] = relationship()


class PlannerWeek(IdMixin, TimestampMixin, Base):
    """A roadmap week's title and goal ("Week 3 · OOP and reusable code"). Tasks stay dated."""

    __tablename__ = "planner_weeks"
    __table_args__ = (UniqueConstraint("planner_id", "week_number", name="uq_planner_week"),)

    planner_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("planners.id", ondelete="CASCADE"), index=True)
    week_number: Mapped[int] = mapped_column(Integer)  # 1 = the week containing start_date
    title: Mapped[str] = mapped_column(String(160), default="")
    goal: Mapped[str] = mapped_column(Text, default="")


class PlannerTemplate(IdMixin, TimestampMixin, Base):
    """A student's own reusable plan (see app/schemas/templates.py for the data format). Private to them."""

    __tablename__ = "planner_templates"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    data: Mapped[dict] = mapped_column(JSON)
