"""Weekly reviews and learning analytics, computed from the student's actual task data."""

import uuid
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.models import Mistake, Planner, StudyTask, Subject, Topic, User, WeeklyReview
from app.schemas.learning import (
    AnalyticsOverview,
    DayPoint,
    SubjectAnalytics,
    WeekReviewPage,
    WeeklyReviewIn,
    WeeklyReviewOut,
    WeekSummary,
    WeekTopic,
)
from app.services.dashboard import _local_date, _pct, _streaks
from app.services.planners import owned_planner

router = APIRouter(tags=["progress"])
write = [Depends(csrf_protect)]


def _tz(user: User) -> ZoneInfo:
    return ZoneInfo(user.profile.timezone)


def _monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def _planner_topics(db: Session, planner_id: uuid.UUID) -> list[WeekTopic]:
    rows = db.execute(
        select(Topic, Subject).join(Subject).where(Subject.planner_id == planner_id).order_by(Subject.created_at, Topic.order_index)
    ).all()
    return [WeekTopic(id=t.id, title=t.title, subject=s.name, subject_color=s.color) for t, s in rows]


def _week_summary(db: Session, user: User, planner: Planner, week_start: date) -> WeekSummary:
    today = datetime.now(_tz(user)).date()
    week_end = week_start + timedelta(days=6)
    tasks = db.scalars(
        select(StudyTask)
        .where(StudyTask.planner_id == planner.id, StudyTask.scheduled_date.between(week_start, week_end))
        .options(selectinload(StudyTask.topic).selectinload(Topic.subject))
        .order_by(StudyTask.scheduled_date, StudyTask.start_time)
    ).all()
    done = [t for t in tasks if t.status == "completed"]
    studied: dict[uuid.UUID, WeekTopic] = {}
    for t in done:
        if t.topic and t.topic.id not in studied:
            studied[t.topic.id] = WeekTopic(id=t.topic.id, title=t.topic.title, subject=t.topic.subject.name, subject_color=t.topic.subject.color)
    open_mistakes = db.scalar(
        select(func.count(Mistake.id)).where(Mistake.user_id == user.id, Mistake.planner_id == planner.id, Mistake.review_status != "mastered")
    )
    return WeekSummary(
        planner_id=planner.id,
        planner_title=planner.title,
        week_start=week_start,
        week_end=week_end,
        week_number=max(1, (week_start - _monday(planner.start_date)).days // 7 + 1),
        planned_minutes=sum(t.duration_minutes for t in tasks),
        completed_minutes=sum(t.duration_minutes for t in done),
        tasks_planned=len(tasks),
        tasks_completed=len(done),
        missed_tasks=[t.title for t in tasks if t.status == "pending" and t.scheduled_date < today],
        studied_topics=list(studied.values()),
        open_mistakes=open_mistakes or 0,
    )


def _review_out(r: WeeklyReview, topics: dict[uuid.UUID, WeekTopic]) -> WeeklyReviewOut:
    return WeeklyReviewOut(
        id=r.id,
        planner_id=r.planner_id,
        week_start=r.week_start,
        # Topics deleted since the review was written simply drop out.
        weak_topics=[topics[uuid.UUID(str(i))] for i in r.weak_topic_ids if uuid.UUID(str(i)) in topics],
        went_well=r.went_well,
        next_week_priorities=r.next_week_priorities,
        rating=r.rating,
        confusing=r.confusing,
        actual_minutes=r.actual_minutes,
        planned_minutes=r.planned_minutes,
        completed_minutes=r.completed_minutes,
        tasks_planned=r.tasks_planned,
        tasks_completed=r.tasks_completed,
        updated_at=r.updated_at,
    )


@router.get("/weekly-reviews/week", response_model=WeekReviewPage)
def review_week(user: CurrentUser, db: DbSession, planner_id: uuid.UUID, week_start: date | None = None):
    planner = owned_planner(db, user, planner_id)
    start = _monday(week_start or datetime.now(_tz(user)).date())
    topics = _planner_topics(db, planner.id)
    review = db.scalar(select(WeeklyReview).where(WeeklyReview.user_id == user.id, WeeklyReview.planner_id == planner.id, WeeklyReview.week_start == start))
    by_id = {t.id: t for t in topics}
    return WeekReviewPage(summary=_week_summary(db, user, planner, start), review=_review_out(review, by_id) if review else None, all_topics=topics)


@router.get("/weekly-reviews", response_model=list[WeeklyReviewOut])
def list_reviews(user: CurrentUser, db: DbSession, planner_id: uuid.UUID):
    planner = owned_planner(db, user, planner_id)
    by_id = {t.id: t for t in _planner_topics(db, planner.id)}
    rows = db.scalars(
        select(WeeklyReview).where(WeeklyReview.user_id == user.id, WeeklyReview.planner_id == planner.id).order_by(WeeklyReview.week_start.desc())
    ).all()
    return [_review_out(r, by_id) for r in rows]


@router.put("/weekly-reviews", response_model=WeeklyReviewOut, dependencies=write)
def save_review(body: WeeklyReviewIn, user: CurrentUser, db: DbSession):
    planner = owned_planner(db, user, body.planner_id)
    start = _monday(body.week_start)
    if start > _monday(datetime.now(_tz(user)).date()):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "You can only review this week or earlier weeks")
    topics = {t.id: t for t in _planner_topics(db, planner.id)}
    if any(tid not in topics for tid in body.weak_topic_ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Weak topics must come from this planner")

    summary = _week_summary(db, user, planner, start)
    review = db.scalar(select(WeeklyReview).where(WeeklyReview.user_id == user.id, WeeklyReview.planner_id == planner.id, WeeklyReview.week_start == start))
    if not review:
        review = WeeklyReview(user_id=user.id, planner_id=planner.id, week_start=start)
        db.add(review)
    review.weak_topic_ids = [str(i) for i in dict.fromkeys(body.weak_topic_ids)]
    review.went_well = body.went_well
    review.next_week_priorities = body.next_week_priorities
    review.rating = body.rating
    review.confusing = body.confusing
    review.actual_minutes = body.actual_minutes
    review.planned_minutes = summary.planned_minutes
    review.completed_minutes = summary.completed_minutes
    review.tasks_planned = summary.tasks_planned
    review.tasks_completed = summary.tasks_completed
    db.commit()
    db.refresh(review)
    return _review_out(review, topics)


# ── Analytics ─────────────────────────────────────────────────────


def _user_tasks(db: Session, user: User, active_only: bool = False):
    query = select(StudyTask).join(Planner).where(Planner.user_id == user.id, Planner.deleted_at.is_(None))
    if active_only:
        query = query.where(Planner.status == "active")
    return db.scalars(query.options(selectinload(StudyTask.subject))).all()


@router.get("/analytics/overview", response_model=AnalyticsOverview)
def analytics_overview(user: CurrentUser, db: DbSession, days: int = Query(default=30, ge=7, le=365)):
    tz = _tz(user)
    today = datetime.now(tz).date()
    start = today - timedelta(days=days - 1)
    tasks = _user_tasks(db, user)

    done = [t for t in tasks if t.status == "completed" and t.completed_at]
    all_active_days = {_local_date(t.completed_at, tz) for t in done}
    streak, best = _streaks(all_active_days, today)

    per_day = {start + timedelta(days=i): [0, 0] for i in range(days)}
    weekday = [0] * 7
    for t in done:
        d = _local_date(t.completed_at, tz)
        if d in per_day:
            per_day[d][0] += t.duration_minutes
            per_day[d][1] += 1
            weekday[d.weekday()] += t.duration_minutes

    due = [t for t in tasks if start <= t.scheduled_date <= today]
    due_done = sum(t.status == "completed" for t in due)
    missed = sum(t.status == "pending" and t.scheduled_date < today for t in due)
    active_days = sum(1 for m, _ in per_day.values() if m)

    topic_rows = db.execute(
        select(Topic.status)
        .join(Subject)
        .join(Planner)
        .where(Planner.user_id == user.id, Planner.deleted_at.is_(None), Planner.status == "active")
    ).scalars().all()
    mistakes = dict(
        db.execute(select(Mistake.review_status, func.count(Mistake.id)).where(Mistake.user_id == user.id).group_by(Mistake.review_status)).all()
    )
    return AnalyticsOverview(
        start=start,
        end=today,
        days=[DayPoint(date=d, minutes=m, tasks=n) for d, (m, n) in per_day.items()],
        total_minutes=sum(m for m, _ in per_day.values()),
        tasks_completed=sum(n for _, n in per_day.values()),
        tasks_due=len(due),
        completion_rate=_pct(due_done, len(due)),
        active_days=active_days,
        consistency=_pct(active_days, days),
        streak_days=streak,
        best_streak=best,
        missed_tasks=missed,
        syllabus_completion=_pct(sum(s == "completed" for s in topic_rows), len(topic_rows)),
        weekday_minutes=weekday,
        open_mistakes=mistakes.get("new", 0) + mistakes.get("reviewing", 0),
        mastered_mistakes=mistakes.get("mastered", 0),
    )


@router.get("/analytics/subjects", response_model=list[SubjectAnalytics])
def analytics_subjects(user: CurrentUser, db: DbSession):
    today = datetime.now(_tz(user)).date()
    subjects = db.scalars(
        select(Subject)
        .join(Planner)
        .where(Planner.user_id == user.id, Planner.deleted_at.is_(None), Planner.status == "active")
        .options(selectinload(Subject.topics), selectinload(Subject.planner))
        .order_by(Planner.created_at, Subject.created_at)
    ).all()
    tasks_by_subject: dict[uuid.UUID, list[StudyTask]] = {}
    for t in _user_tasks(db, user, active_only=True):
        if t.subject_id:
            tasks_by_subject.setdefault(t.subject_id, []).append(t)
    open_mistakes = dict(
        db.execute(
            select(Mistake.subject_id, func.count(Mistake.id))
            .where(Mistake.user_id == user.id, Mistake.review_status != "mastered", Mistake.subject_id.is_not(None))
            .group_by(Mistake.subject_id)
        ).all()
    )
    out = []
    for s in subjects:
        tasks = tasks_by_subject.get(s.id, [])
        done = [t for t in tasks if t.status == "completed"]
        out.append(
            SubjectAnalytics(
                subject_id=s.id,
                name=s.name,
                color=s.color,
                planner=s.planner.title,
                planned_minutes=sum(t.duration_minutes for t in tasks),
                completed_minutes=sum(t.duration_minutes for t in done),
                tasks_total=len(tasks),
                tasks_done=len(done),
                tasks_missed=sum(t.status == "pending" and t.scheduled_date < today for t in tasks),
                topics_total=len(s.topics),
                topics_done=sum(t.status == "completed" for t in s.topics),
                open_mistakes=open_mistakes.get(s.id, 0),
            )
        )
    return out
