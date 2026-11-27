import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

NoteKind = Literal["note", "revision", "reflection"]
MistakeStatus = Literal["new", "reviewing", "mastered"]


class Links(BaseModel):
    """Optional links to the student's own planner, subject or topic.

    The most specific id wins: a topic implies its subject, a subject its planner.
    """

    planner_id: uuid.UUID | None = None
    subject_id: uuid.UUID | None = None
    topic_id: uuid.UUID | None = None


class LinksOut(BaseModel):
    planner_id: uuid.UUID | None
    subject_id: uuid.UUID | None
    topic_id: uuid.UUID | None
    planner: str | None = None
    subject: str | None = None
    subject_color: str | None = None
    topic: str | None = None


# ── Notes ──


class NoteIn(Links):
    kind: NoteKind = "note"
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(default="", max_length=20_000)
    pinned: bool = False


class NoteUpdate(Links):
    kind: NoteKind | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    content: str | None = Field(default=None, max_length=20_000)
    pinned: bool | None = None


class NoteOut(LinksOut):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    kind: str
    title: str
    content: str
    pinned: bool
    created_at: datetime
    updated_at: datetime


# ── Mistakes ──


class MistakeIn(Links):
    question: str = Field(min_length=1, max_length=5000)
    my_answer: str | None = Field(default=None, max_length=5000)
    correct_explanation: str = Field(default="", max_length=10_000)
    source: str | None = Field(default=None, max_length=120)


class MistakeUpdate(Links):
    question: str | None = Field(default=None, min_length=1, max_length=5000)
    my_answer: str | None = Field(default=None, max_length=5000)
    correct_explanation: str | None = Field(default=None, max_length=10_000)
    source: str | None = Field(default=None, max_length=120)
    review_status: MistakeStatus | None = None


class MistakeOut(LinksOut):
    id: uuid.UUID
    question: str
    my_answer: str | None
    correct_explanation: str
    source: str | None
    review_status: str
    review_count: int
    last_reviewed_at: datetime | None
    created_at: datetime


class ReviewIn(BaseModel):
    got_it_right: bool


# ── Weekly reviews ──


class WeekTopic(BaseModel):
    id: uuid.UUID
    title: str
    subject: str
    subject_color: str


class WeekSummary(BaseModel):
    planner_id: uuid.UUID
    planner_title: str
    week_start: date
    week_end: date
    week_number: int
    planned_minutes: int
    completed_minutes: int
    tasks_planned: int
    tasks_completed: int
    missed_tasks: list[str]
    studied_topics: list[WeekTopic]  # topics with a completed task this week
    open_mistakes: int


class WeeklyReviewIn(BaseModel):
    planner_id: uuid.UUID
    week_start: date
    weak_topic_ids: list[uuid.UUID] = Field(default_factory=list, max_length=100)
    went_well: str = Field(default="", max_length=5000)
    next_week_priorities: str = Field(default="", max_length=5000)
    rating: int | None = Field(default=None, ge=1, le=5)
    confusing: str = Field(default="", max_length=5000)
    actual_minutes: int | None = Field(default=None, ge=0, le=7 * 24 * 60)


class WeeklyReviewOut(BaseModel):
    id: uuid.UUID
    planner_id: uuid.UUID
    week_start: date
    weak_topics: list[WeekTopic]
    went_well: str
    next_week_priorities: str
    rating: int | None
    confusing: str
    actual_minutes: int | None
    planned_minutes: int
    completed_minutes: int
    tasks_planned: int
    tasks_completed: int
    updated_at: datetime


class WeekReviewPage(BaseModel):
    summary: WeekSummary
    review: WeeklyReviewOut | None
    all_topics: list[WeekTopic]  # choices for "weak topics"


# ── Analytics ──


class DayPoint(BaseModel):
    date: date
    minutes: int
    tasks: int


class AnalyticsOverview(BaseModel):
    start: date
    end: date
    days: list[DayPoint]
    total_minutes: int
    tasks_completed: int
    tasks_due: int  # scheduled on or before today within the range
    completion_rate: int  # % of due tasks completed
    active_days: int
    consistency: int  # % of days in range with any study
    streak_days: int
    best_streak: int
    missed_tasks: int
    syllabus_completion: int
    weekday_minutes: list[int]  # Mon..Sun totals over the range
    open_mistakes: int
    mastered_mistakes: int


class SubjectAnalytics(BaseModel):
    subject_id: uuid.UUID
    name: str
    color: str
    planner: str
    planned_minutes: int
    completed_minutes: int
    tasks_total: int
    tasks_done: int
    tasks_missed: int
    topics_total: int
    topics_done: int
    open_mistakes: int
