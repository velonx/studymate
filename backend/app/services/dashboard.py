import math
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Planner, RoutineBlock, StudyTask, Subject, User
from app.schemas.dashboard import (
    DashboardSummary, DayFocus, ExamCountdown, FocusSubject, PlannerProgress, RoutineItem, SubjectProgress, TaskOut,
)


def _local_date(dt: datetime, tz: ZoneInfo) -> date:
    if dt.tzinfo is None:  # SQLite drops tzinfo; values are always written in UTC
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(tz).date()


def _pct(done: int, total: int) -> int:
    return round(done * 100 / total) if total else 0


def _streaks(active: set[date], today: date) -> tuple[int, int]:
    current = 0
    day = today if today in active else today - timedelta(days=1)  # today isn't over yet
    while day in active:
        current += 1
        day -= timedelta(days=1)
    best = run = 0
    prev = None
    for d in sorted(active):
        run = run + 1 if prev and d - prev == timedelta(days=1) else 1
        best = max(best, run)
        prev = d
    return current, best


def build_summary(db: Session, user: User) -> DashboardSummary:
    tz = ZoneInfo(user.profile.timezone)
    today = datetime.now(tz).date()

    planners = db.scalars(
        select(Planner)
        .where(Planner.user_id == user.id, Planner.deleted_at.is_(None), Planner.status == "active")
        .options(selectinload(Planner.subjects).selectinload(Subject.topics))
        .order_by(Planner.created_at.desc())
    ).all()
    planner_ids = [p.id for p in planners]
    tasks = db.scalars(
        select(StudyTask).where(StudyTask.planner_id.in_(planner_ids)).options(selectinload(StudyTask.subject))
    ).all() if planner_ids else []

    done = [t for t in tasks if t.status == "completed" and t.completed_at]
    active_days = {_local_date(t.completed_at, tz) for t in done}
    streak, best = _streaks(active_days, today)

    monday = today - timedelta(days=today.weekday())
    week_minutes = [0] * 7
    for t in done:
        d = _local_date(t.completed_at, tz)
        if monday <= d < monday + timedelta(days=7):
            week_minutes[d.weekday()] += t.duration_minutes

    todays = sorted((t for t in tasks if t.scheduled_date == today), key=lambda t: (t.status == "completed", t.start_time or datetime.min.time()))
    today_tasks = [
        TaskOut(id=t.id, title=t.title, subject=t.subject.name if t.subject else None,
                subject_color=t.subject.color if t.subject else None, duration_minutes=t.duration_minutes,
                priority=t.priority, status=t.status, scheduled_date=t.scheduled_date)
        for t in todays
    ]

    subjects: list[SubjectProgress] = []
    for p in planners:
        for s in p.subjects:
            subjects.append(SubjectProgress(name=s.name, color=s.color, total_topics=len(s.topics),
                                            completed_topics=sum(tp.status == "completed" for tp in s.topics)))
    all_topics = sum(s.total_topics for s in subjects)
    done_topics = sum(s.completed_topics for s in subjects)

    upcoming = sorted((p for p in planners if p.exam_date and p.exam_date >= today), key=lambda p: p.exam_date)
    exam = ExamCountdown(planner_title=upcoming[0].title, exam_date=upcoming[0].exam_date,
                         days_left=(upcoming[0].exam_date - today).days) if upcoming else None

    continue_planner = None
    if planners:
        p = planners[0]
        p_tasks = [t for t in tasks if t.planner_id == p.id]
        week_tasks = [t for t in p_tasks if monday <= t.scheduled_date < monday + timedelta(days=7)]
        next_task = next((t.title for t in sorted(p_tasks, key=lambda t: t.scheduled_date)
                          if t.status == "pending" and t.scheduled_date >= today), None)
        continue_planner = PlannerProgress(
            id=p.id, title=p.title,
            current_week=max(1, (today - p.start_date).days // 7 + 1),
            total_weeks=max(1, math.ceil(((p.end_date - p.start_date).days + 1) / 7)),
            week_progress=_pct(sum(t.status == "completed" for t in week_tasks), len(week_tasks)),
            overall_progress=_pct(sum(t.status == "completed" for t in p_tasks), len(p_tasks)),
            next_task=next_task,
        )

    week_focus = []
    for i in range(7):
        day = monday + timedelta(days=i)
        day_tasks = [t for t in tasks if t.scheduled_date == day]
        seen: dict[str, FocusSubject] = {}
        for t in day_tasks:
            if t.subject and t.subject.name not in seen:
                seen[t.subject.name] = FocusSubject(name=t.subject.name, color=t.subject.color)
        week_focus.append(DayFocus(date=day, subjects=list(seen.values()), tasks_total=len(day_tasks),
                                   tasks_done=sum(t.status == "completed" for t in day_tasks)))

    day_type = "saturday" if today.weekday() == 5 else "sunday" if today.weekday() == 6 else "weekday"
    routine_today = [
        RoutineItem(start_time=b.start_time, end_time=b.end_time, title=b.title, details=b.details)
        for b in db.scalars(
            select(RoutineBlock).where(RoutineBlock.user_id == user.id, RoutineBlock.day_type == day_type)
            .order_by(RoutineBlock.start_time.is_(None), RoutineBlock.start_time, RoutineBlock.order_index)
        )
    ]
    rules = [r.strip(" -•\t") for r in (planners[0].study_rules or "").splitlines() if r.strip(" -•\t")] if planners else []
    weekly_target = planners[0].weekly_hours_target * 60 if planners and planners[0].weekly_hours_target else user.preferences.daily_study_target * 7

    return DashboardSummary(
        today=today,
        today_tasks=today_tasks,
        today_completion=_pct(sum(t.status == "completed" for t in todays), len(todays)),
        streak_days=streak,
        best_streak=best,
        week_minutes=week_minutes,
        week_target_minutes=weekly_target,
        syllabus_completion=_pct(done_topics, all_topics),
        active_planners=len(planners),
        exam=exam,
        continue_planner=continue_planner,
        month_active_days=sorted(d.day for d in active_days if d.year == today.year and d.month == today.month),
        subjects=subjects,
        week_focus=week_focus,
        routine_today=routine_today,
        study_rules=rules,
    )
