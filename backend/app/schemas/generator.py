import uuid
from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.schemas.auth import Weekday
from app.schemas.planner import HexColor, PlannerType, Priority
from app.services.syllabus import ParsedSyllabus

MAX_PLAN_TOPICS = 500


class SyllabusParseIn(BaseModel):
    subject: str = Field(min_length=1, max_length=120)
    text: str = Field(min_length=1, max_length=20_000)


class SyllabusParseOut(ParsedSyllabus):
    pass


class TopicPlan(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    estimated_minutes: int = Field(default=60, ge=15, le=600)


class ChapterPlan(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    topics: list[TopicPlan] = Field(max_length=MAX_PLAN_TOPICS)


class SubjectPlan(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    color: HexColor = "#FFD66B"
    priority: Priority = "medium"
    difficulty: Priority = "medium"
    chapters: list[ChapterPlan] = Field(default_factory=list, max_length=100)


class PlanRequest(BaseModel):
    """The questionnaire. Nothing is saved to the student's planners until they approve."""

    title: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    planner_type: PlannerType = "exam"
    start_date: date
    end_date: date
    exam_date: date | None = None
    daily_minutes: int = Field(default=120, ge=30, le=720)
    study_days: list[Weekday] = Field(min_length=1, max_length=7)
    start_time: time = time(18, 0)
    session_minutes: int = Field(default=60, ge=20, le=180)
    break_minutes: int = Field(default=10, ge=0, le=60)
    revision_days: int = Field(default=3, ge=0, le=14)
    subjects: list[SubjectPlan] = Field(min_length=1, max_length=20)

    @model_validator(mode="after")
    def _check(self):
        if self.end_date < self.start_date:
            raise ValueError("End date must be on or after the start date")
        if (self.end_date - self.start_date).days > 366:
            raise ValueError("Plans can cover at most one year")
        if self.exam_date and not self.start_date < self.exam_date:
            raise ValueError("Exam date must be after the start date")
        if sum(len(c.topics) for s in self.subjects for c in s.chapters) > MAX_PLAN_TOPICS:
            raise ValueError(f"A plan can have at most {MAX_PLAN_TOPICS} topics")
        return self


TaskKind = Literal["study", "revision", "mock"]


class DraftTask(BaseModel):
    scheduled_date: date
    start_time: time | None
    duration_minutes: int
    title: str
    kind: TaskKind
    priority: Priority
    subject_index: int | None
    chapter_index: int | None = None
    topic_index: int | None = None


class Issue(BaseModel):
    level: Literal["error", "warning", "info"]
    message: str


class PlanSummary(BaseModel):
    study_days: int
    learning_days: int
    revision_days: int
    first_day: date | None
    last_day: date | None
    total_minutes: int
    capacity_minutes: int
    topics_total: int
    topics_scheduled: int


class PlanResult(BaseModel):
    tasks: list[DraftTask]
    summary: PlanSummary
    issues: list[Issue]

    @property
    def has_errors(self) -> bool:
        return any(i.level == "error" for i in self.issues)


class ProposalOut(BaseModel):
    id: uuid.UUID
    status: str
    created_at: datetime
    planner_id: uuid.UUID | None
    request: PlanRequest
    result: PlanResult
    can_approve: bool

