import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class FocusStart(BaseModel):
    mode: Literal["countdown", "stopwatch"] = "stopwatch"
    planned_minutes: int | None = Field(default=None, ge=1, le=240)
    task_id: uuid.UUID | None = None
    planner_id: uuid.UUID | None = None
    subject_id: uuid.UUID | None = None
    topic_id: uuid.UUID | None = None
    label: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def _countdown_needs_target(self):
        if self.mode == "countdown" and not self.planned_minutes:
            raise ValueError("Pick how many minutes to focus for")
        if self.mode == "stopwatch":
            self.planned_minutes = None
        return self


class FocusFinish(BaseModel):
    complete_task: bool = False


class FocusOut(BaseModel):
    id: uuid.UUID
    status: Literal["running", "paused", "finished"]
    mode: Literal["countdown", "stopwatch"]
    planned_minutes: int | None
    label: str | None
    planner_id: uuid.UUID | None
    subject_id: uuid.UUID | None
    subject: str | None
    subject_color: str | None
    topic_id: uuid.UUID | None
    topic: str | None
    task_id: uuid.UUID | None
    task_title: str | None
    started_at: datetime
    ended_at: datetime | None
    # The clock: elapsed = base_seconds + (now - resumed_at) while running. server_now lets the browser
    # correct for a wrong device clock. For finished sessions base_seconds is the recorded time.
    base_seconds: int
    resumed_at: datetime | None
    server_now: datetime


class FinishOut(BaseModel):
    session: FocusOut
    saved: bool  # false when it was too short to count
    task_completed: bool


class DayFocus(BaseModel):
    date: date
    seconds: int


class SubjectFocus(BaseModel):
    subject_id: uuid.UUID | None
    name: str
    color: str | None
    seconds: int


class FocusSummary(BaseModel):
    today: date
    today_seconds: int
    range_seconds: int
    sessions: int
    longest_seconds: int
    streak_days: int
    by_day: list[DayFocus]
    by_subject: list[SubjectFocus]
