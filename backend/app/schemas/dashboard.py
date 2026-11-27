import uuid
from datetime import date, time

from pydantic import BaseModel


class TaskOut(BaseModel):
    id: uuid.UUID
    title: str
    subject: str | None
    subject_color: str | None
    duration_minutes: int
    priority: str
    status: str
    scheduled_date: date


class PlannerProgress(BaseModel):
    id: uuid.UUID
    title: str
    current_week: int
    total_weeks: int
    week_progress: int  # percent of this week's tasks done
    overall_progress: int  # percent of all tasks done
    next_task: str | None


class ExamCountdown(BaseModel):
    planner_title: str
    exam_date: date
    days_left: int


class SubjectProgress(BaseModel):
    name: str
    color: str
    completed_topics: int
    total_topics: int


class FocusSubject(BaseModel):
    name: str
    color: str


class DayFocus(BaseModel):
    date: date
    subjects: list[FocusSubject]
    tasks_total: int
    tasks_done: int


class RoutineItem(BaseModel):
    start_time: time | None
    end_time: time | None
    title: str
    details: str


class DashboardSummary(BaseModel):
    today: date
    today_tasks: list[TaskOut]
    today_completion: int
    streak_days: int
    best_streak: int
    week_minutes: list[int]  # Mon..Sun of the current week
    week_target_minutes: int
    syllabus_completion: int
    active_planners: int
    exam: ExamCountdown | None
    continue_planner: PlannerProgress | None
    month_active_days: list[int]
    subjects: list[SubjectProgress]
    week_focus: list[DayFocus] = []  # Mon..Sun of the current week
    routine_today: list[RoutineItem] = []
    study_rules: list[str] = []  # from the planner you're continuing
