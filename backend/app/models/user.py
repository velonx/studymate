import uuid
from datetime import datetime, time

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, Time, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.models.mixins import IdMixin, TimestampMixin


class User(IdMixin, TimestampMixin, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    auth_provider: Mapped[str] = mapped_column(String(20), default="email")  # email | google
    google_sub: Mapped[str | None] = mapped_column(String(64), unique=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # Bumped by "sign out everywhere"; tokens carrying an older value stop working.
    session_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    profile: Mapped["Profile"] = relationship(back_populates="user", uselist=False, cascade="all, delete-orphan")
    preferences: Mapped["UserPreferences"] = relationship(back_populates="user", uselist=False, cascade="all, delete-orphan")


class Profile(IdMixin, TimestampMixin, Base):
    __tablename__ = "profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    education_level: Mapped[str | None] = mapped_column(String(40))
    institution: Mapped[str | None] = mapped_column(String(160))
    course: Mapped[str | None] = mapped_column(String(120))
    semester: Mapped[str | None] = mapped_column(String(40))
    learning_goal: Mapped[str | None] = mapped_column(Text)
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Kolkata")
    avatar_url: Mapped[str | None] = mapped_column(Text)
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False)

    user: Mapped[User] = relationship(back_populates="profile")


class UserPreferences(IdMixin, TimestampMixin, Base):
    __tablename__ = "user_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True)
    theme: Mapped[str] = mapped_column(String(30), default="sunny")
    accent_color: Mapped[str] = mapped_column(String(9), default="default")
    daily_study_target: Mapped[int] = mapped_column(Integer, default=120)  # minutes
    preferred_start_time: Mapped[time | None] = mapped_column(Time)
    preferred_end_time: Mapped[time | None] = mapped_column(Time)
    weekly_holidays: Mapped[str] = mapped_column(String(80), default="")  # comma-separated weekday names
    notifications_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    # Minutes before a timed task's start that the reminder fires.
    reminder_lead_minutes: Mapped[int] = mapped_column(Integer, default=10, server_default="10")

    user: Mapped[User] = relationship(back_populates="preferences")


class PushSubscription(IdMixin, TimestampMixin, Base):
    """A browser/phone the student allowed reminders on (Web Push). Deleted when the push service says it's gone."""

    __tablename__ = "push_subscriptions"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    endpoint: Mapped[str] = mapped_column(Text, unique=True)
    p256dh: Mapped[str] = mapped_column(String(128))
    auth: Mapped[str] = mapped_column(String(64))
