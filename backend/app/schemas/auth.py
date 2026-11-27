import uuid
from datetime import time
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    # The student confirms the terms and that they're 13+ or have a parent's permission.
    accept_terms: bool = False
    invite_code: str | None = Field(default=None, max_length=64)

    @field_validator("full_name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        return v.strip()


class LoginIn(BaseModel):
    # Plain string: format rules belong to registration, not to looking up an existing account.
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=128)


class GoogleIn(BaseModel):
    credential: str = Field(min_length=10)
    # Only needed when this sign-in creates a new account.
    accept_terms: bool = False
    invite_code: str | None = Field(default=None, max_length=64)


class DeleteAccountIn(BaseModel):
    password: str | None = Field(default=None, max_length=128)
    confirm_email: str | None = Field(default=None, max_length=320)


EducationLevel = Literal["school", "undergraduate", "postgraduate", "competitive_exam", "skill_learning", "self_learning"]


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    full_name: str
    education_level: str | None
    institution: str | None
    course: str | None
    semester: str | None
    learning_goal: str | None
    timezone: str
    avatar_url: str | None
    onboarding_completed: bool


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    education_level: EducationLevel | None = None
    institution: str | None = Field(default=None, max_length=160)
    course: str | None = Field(default=None, max_length=120)
    semester: str | None = Field(default=None, max_length=40)
    learning_goal: str | None = Field(default=None, max_length=500)
    timezone: str | None = Field(default=None, max_length=64)
    onboarding_completed: bool | None = None


Theme = Literal["sunny", "paper", "minimal", "dark_focus", "pastel", "midnight"]
Weekday = Literal["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


class PreferencesOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    theme: str
    accent_color: str
    daily_study_target: int
    preferred_start_time: time | None
    preferred_end_time: time | None
    weekly_holidays: list[str]
    notifications_enabled: bool
    reminder_lead_minutes: int

    @field_validator("weekly_holidays", mode="before")
    @classmethod
    def split_days(cls, v):
        if isinstance(v, str):
            return [d for d in v.split(",") if d]
        return v


class PreferencesUpdate(BaseModel):
    theme: Theme | None = None
    # "default" follows the theme's own accent; a hex colour overrides it.
    accent_color: str | None = Field(default=None, pattern=r"^(#[0-9A-Fa-f]{6}|default)$")
    daily_study_target: int | None = Field(default=None, ge=15, le=16 * 60)
    preferred_start_time: time | None = None
    preferred_end_time: time | None = None
    weekly_holidays: list[Weekday] | None = None
    notifications_enabled: bool | None = None
    reminder_lead_minutes: int | None = Field(default=None, ge=0, le=120)


class MeOut(BaseModel):
    id: uuid.UUID
    email: EmailStr
    auth_provider: str
    profile: ProfileOut
    preferences: PreferencesOut
