"""The planner template format.

A template is a planner with the dates taken out: tasks are stored as (week, weekday)
so it can be applied from any start date. Students create them from their own planners,
download them as files, and import files from classmates. Starter templates shipped with
StudyMate are just files in this same format (app/templates_data/*.json).
"""

from datetime import time
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.schemas.planner import HexColor, PlannerType, Priority

FORMAT = "studymate-template"
MAX_WEEKS = 52


class TChapter(BaseModel):
    key: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=200)


class TTopic(BaseModel):
    key: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=200)
    chapter_key: str | None = Field(default=None, max_length=64)
    estimated_minutes: int | None = Field(default=None, ge=5, le=1440)


class TSubject(BaseModel):
    key: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=120)
    color: HexColor = "#FFD66B"
    priority: Priority = "medium"
    difficulty: Priority = "medium"
    target_hours: float | None = Field(default=None, ge=0, le=2000)
    chapters: list[TChapter] = Field(default_factory=list, max_length=100)
    topics: list[TTopic] = Field(default_factory=list, max_length=500)


class TWeek(BaseModel):
    week: int = Field(ge=1, le=MAX_WEEKS)
    title: str = Field(default="", max_length=160)
    goal: str = Field(default="", max_length=2000)


class TTask(BaseModel):
    week: int = Field(ge=1, le=MAX_WEEKS)
    day: int = Field(ge=0, le=6)  # 0 = Monday … 6 = Sunday
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    start_time: time | None = None
    duration_minutes: int = Field(default=30, ge=5, le=720)
    priority: Priority = "medium"
    subject_key: str | None = Field(default=None, max_length=64)
    topic_key: str | None = Field(default=None, max_length=64)


class TRoutineBlock(BaseModel):
    day_type: Literal["weekday", "saturday", "sunday"] = "weekday"
    start_time: time | None = None
    end_time: time | None = None
    title: str = Field(min_length=1, max_length=120)
    details: str = Field(default="", max_length=1000)


class TemplateData(BaseModel):
    format: Literal["studymate-template"] = FORMAT
    version: Literal[1] = 1
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=2000)
    planner_type: PlannerType = "personal"
    weeks: int = Field(ge=1, le=MAX_WEEKS)
    study_rules: str = Field(default="", max_length=4000)
    weekly_hours_target: int | None = Field(default=None, ge=1, le=100)
    subjects: list[TSubject] = Field(default_factory=list, max_length=50)
    week_goals: list[TWeek] = Field(default_factory=list, max_length=MAX_WEEKS)
    tasks: list[TTask] = Field(default_factory=list, max_length=5000)
    routine: list[TRoutineBlock] = Field(default_factory=list, max_length=60)

    @model_validator(mode="after")
    def _consistent(self):
        if any(t.week > self.weeks for t in self.tasks) or any(w.week > self.weeks for w in self.week_goals):
            raise ValueError("A task or week goal falls after the template's last week")
        subject_keys = {s.key for s in self.subjects}
        topic_keys = {t.key for s in self.subjects for t in s.topics}
        if len(subject_keys) != len(self.subjects) or len(topic_keys) != sum(len(s.topics) for s in self.subjects):
            raise ValueError("Subject and topic keys must be unique")
        for t in self.tasks:
            if t.subject_key and t.subject_key not in subject_keys:
                raise ValueError(f"Task “{t.title}” refers to an unknown subject")
            if t.topic_key and t.topic_key not in topic_keys:
                raise ValueError(f"Task “{t.title}” refers to an unknown topic")
        return self

    def counts(self) -> dict:
        return {
            "weeks": self.weeks,
            "subjects": [s.name for s in self.subjects],
            "topics": sum(len(s.topics) for s in self.subjects),
            "tasks": len(self.tasks),
            "has_routine": bool(self.routine),
        }
