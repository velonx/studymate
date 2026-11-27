import uuid
from datetime import date, time
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

PlannerType = Literal["exam", "semester", "skill_learning", "personal"]
PlannerStatus = Literal["draft", "active", "completed", "archived"]
Priority = Literal["low", "medium", "high"]
TaskStatus = Literal["pending", "completed", "skipped"]
TopicStatus = Literal["not_started", "in_progress", "completed"]
HexColor = Annotated[str, Field(pattern=r"^#[0-9A-Fa-f]{6}$")]


class _Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ── Planners ──────────────────────────────────────────────────────


class PlannerIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    planner_type: PlannerType = "personal"
    start_date: date
    end_date: date
    exam_date: date | None = None
    study_rules: str = Field(default="", max_length=4000)
    weekly_hours_target: int | None = Field(default=None, ge=1, le=100)

    @model_validator(mode="after")
    def _dates(self):
        if self.end_date < self.start_date:
            raise ValueError("End date must be on or after the start date")
        if self.exam_date and self.exam_date < self.start_date:
            raise ValueError("Exam date must be on or after the start date")
        return self


class PlannerUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    planner_type: PlannerType | None = None
    start_date: date | None = None
    end_date: date | None = None
    exam_date: date | None = None
    status: PlannerStatus | None = None
    study_rules: str | None = Field(default=None, max_length=4000)
    weekly_hours_target: int | None = Field(default=None, ge=1, le=100)


class PlannerSummary(_Out):
    id: uuid.UUID
    title: str
    description: str | None
    planner_type: str
    status: str
    start_date: date
    end_date: date
    exam_date: date | None
    study_rules: str = ""
    weekly_hours_target: int | None = None
    subject_count: int = 0
    topics_total: int = 0
    topics_done: int = 0
    tasks_total: int = 0
    tasks_done: int = 0


# ── Subjects & topics ─────────────────────────────────────────────


class ChapterIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)


class ChapterUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    order_index: int | None = Field(default=None, ge=0)


class ChapterOut(_Out):
    id: uuid.UUID
    title: str
    order_index: int


class TopicIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    chapter_id: uuid.UUID | None = None
    estimated_minutes: int | None = Field(default=None, ge=5, le=1440)


class TopicUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    estimated_minutes: int | None = Field(default=None, ge=5, le=1440)
    status: TopicStatus | None = None
    order_index: int | None = Field(default=None, ge=0)
    chapter_id: uuid.UUID | None = None  # explicit null moves the topic out of its chapter


class TopicOut(_Out):
    id: uuid.UUID
    chapter_id: uuid.UUID | None
    title: str
    order_index: int
    estimated_minutes: int | None
    status: str


class SubjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    priority: Priority = "medium"
    difficulty: Priority = "medium"
    color: HexColor = "#FFD66B"
    target_hours: float | None = Field(default=None, ge=0, le=2000)


class SubjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    priority: Priority | None = None
    difficulty: Priority | None = None
    color: HexColor | None = None
    target_hours: float | None = Field(default=None, ge=0, le=2000)


class SubjectOut(_Out):
    id: uuid.UUID
    name: str
    priority: str
    difficulty: str
    color: str
    target_hours: float | None
    chapters: list[ChapterOut]
    topics: list[TopicOut]


class WeekOut(_Out):
    week_number: int
    title: str
    goal: str


class WeekIn(BaseModel):
    title: str = Field(default="", max_length=160)
    goal: str = Field(default="", max_length=2000)


class PlannerDetail(PlannerSummary):
    subjects: list[SubjectOut]
    weeks: list[WeekOut] = []


# ── Tasks ─────────────────────────────────────────────────────────


class TaskIn(BaseModel):
    planner_id: uuid.UUID
    subject_id: uuid.UUID | None = None
    topic_id: uuid.UUID | None = None
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    scheduled_date: date
    start_time: time | None = None
    duration_minutes: int = Field(default=30, ge=5, le=720)
    priority: Priority = "medium"


class TaskUpdate(BaseModel):
    subject_id: uuid.UUID | None = None
    topic_id: uuid.UUID | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    scheduled_date: date | None = None
    start_time: time | None = None
    duration_minutes: int | None = Field(default=None, ge=5, le=720)
    priority: Priority | None = None
    status: TaskStatus | None = None


class TaskDetail(_Out):
    id: uuid.UUID
    planner_id: uuid.UUID
    planner_title: str
    subject_id: uuid.UUID | None
    subject: str | None
    subject_color: str | None
    topic_id: uuid.UUID | None
    topic: str | None
    title: str
    description: str | None
    scheduled_date: date
    start_time: time | None
    duration_minutes: int
    priority: str
    status: str
