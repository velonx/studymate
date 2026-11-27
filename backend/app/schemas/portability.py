"""The StudyMate export file. Import reads the same shape back.

Ids in the file are only used to connect records *within the file* (a task to its
topic, a note to its subject); import always creates fresh rows with new ids.
"""

from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.learning import MistakeStatus, NoteKind
from app.schemas.templates import TemplateData
from app.schemas.planner import PlannerStatus, PlannerType, Priority, TaskStatus, TopicStatus

FORMAT = "studymate-export"
VERSION = 1


class ChapterX(BaseModel):
    id: str = Field(max_length=64)
    title: str = Field(min_length=1, max_length=200)
    order_index: int = Field(default=0, ge=0)


class TopicX(BaseModel):
    id: str = Field(max_length=64)
    chapter_id: str | None = Field(default=None, max_length=64)
    title: str = Field(min_length=1, max_length=200)
    order_index: int = Field(default=0, ge=0)
    estimated_minutes: int | None = Field(default=None, ge=1, le=1440)
    status: TopicStatus = "not_started"


class SubjectX(BaseModel):
    id: str = Field(max_length=64)
    name: str = Field(min_length=1, max_length=120)
    priority: Priority = "medium"
    difficulty: Priority = "medium"
    color: str = Field(default="#FFD66B", pattern=r"^#[0-9A-Fa-f]{6}$")
    target_hours: float | None = Field(default=None, ge=0, le=2000)
    chapters: list[ChapterX] = Field(default_factory=list, max_length=200)
    topics: list[TopicX] = Field(default_factory=list, max_length=1000)


class TaskX(BaseModel):
    subject_id: str | None = Field(default=None, max_length=64)
    topic_id: str | None = Field(default=None, max_length=64)
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    scheduled_date: date
    start_time: time | None = None
    duration_minutes: int = Field(default=30, ge=5, le=720)
    priority: Priority = "medium"
    status: TaskStatus = "pending"
    completed_at: datetime | None = None


class ReviewX(BaseModel):
    week_start: date
    weak_topic_ids: list[str] = Field(default_factory=list, max_length=100)
    went_well: str = Field(default="", max_length=5000)
    next_week_priorities: str = Field(default="", max_length=5000)
    rating: int | None = Field(default=None, ge=1, le=5)
    confusing: str = Field(default="", max_length=5000)
    actual_minutes: int | None = Field(default=None, ge=0, le=7 * 24 * 60)
    planned_minutes: int = Field(default=0, ge=0)
    completed_minutes: int = Field(default=0, ge=0)
    tasks_planned: int = Field(default=0, ge=0)
    tasks_completed: int = Field(default=0, ge=0)


class WeekX(BaseModel):
    week_number: int = Field(ge=1, le=60)
    title: str = Field(default="", max_length=160)
    goal: str = Field(default="", max_length=2000)


class RoutineX(BaseModel):
    day_type: Literal["weekday", "saturday", "sunday"] = "weekday"
    start_time: time | None = None
    end_time: time | None = None
    title: str = Field(min_length=1, max_length=120)
    details: str = Field(default="", max_length=1000)


class PlannerX(BaseModel):
    id: str = Field(max_length=64)
    title: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    planner_type: PlannerType = "personal"
    status: PlannerStatus = "active"
    start_date: date
    end_date: date
    exam_date: date | None = None
    study_rules: str = Field(default="", max_length=4000)
    weekly_hours_target: int | None = Field(default=None, ge=1, le=100)
    weeks: list[WeekX] = Field(default_factory=list, max_length=60)
    subjects: list[SubjectX] = Field(default_factory=list, max_length=50)
    tasks: list[TaskX] = Field(default_factory=list, max_length=5000)
    weekly_reviews: list[ReviewX] = Field(default_factory=list, max_length=200)


class LinksX(BaseModel):
    planner_id: str | None = Field(default=None, max_length=64)
    subject_id: str | None = Field(default=None, max_length=64)
    topic_id: str | None = Field(default=None, max_length=64)


class NoteX(LinksX):
    kind: NoteKind = "note"
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(default="", max_length=20_000)
    pinned: bool = False


class MistakeX(LinksX):
    question: str = Field(min_length=1, max_length=5000)
    my_answer: str | None = Field(default=None, max_length=5000)
    correct_explanation: str = Field(default="", max_length=10_000)
    source: str | None = Field(default=None, max_length=120)
    review_status: MistakeStatus = "new"
    review_count: int = Field(default=0, ge=0)


class FocusX(BaseModel):
    """A finished focus session. Exported for your records; importing a file doesn't restore these."""

    started_at: datetime
    ended_at: datetime | None = None
    seconds: int
    mode: str = "stopwatch"
    planned_minutes: int | None = None
    label: str | None = None
    planner_id: str | None = None
    subject_id: str | None = None
    topic_id: str | None = None


class ExportFile(BaseModel):
    format: Literal["studymate-export"] = FORMAT
    version: Literal[1] = VERSION
    exported_at: datetime
    account: dict = Field(default_factory=dict)  # profile & preferences: informational, never imported
    planners: list[PlannerX] = Field(default_factory=list, max_length=100)
    notes: list[NoteX] = Field(default_factory=list, max_length=5000)
    mistakes: list[MistakeX] = Field(default_factory=list, max_length=5000)
    routine: list[RoutineX] = Field(default_factory=list, max_length=60)
    templates: list[TemplateData] = Field(default_factory=list, max_length=50)
    focus_sessions: list[FocusX] = Field(default_factory=list, max_length=50000)


class ImportCounts(BaseModel):
    planners: int = 0
    subjects: int = 0
    chapters: int = 0
    topics: int = 0
    tasks: int = 0
    weekly_reviews: int = 0
    notes: int = 0
    mistakes: int = 0
    routine_blocks: int = 0
    templates: int = 0


class ImportResult(BaseModel):
    dry_run: bool
    counts: ImportCounts
    warnings: list[str]
