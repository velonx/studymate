"""Turn a planner into a reusable template, and a template back into a new planner."""

import uuid
from datetime import date, timedelta
from decimal import Decimal
from functools import lru_cache
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Chapter, Planner, PlannerWeek, RoutineBlock, StudyTask, Subject, Topic, User
from app.schemas.templates import MAX_WEEKS, TChapter, TemplateData, TRoutineBlock, TSubject, TTask, TTopic, TWeek

STARTERS_DIR = Path(__file__).resolve().parent.parent / "templates_data"


def monday_on_or_after(d: date) -> date:
    return d + timedelta(days=(7 - d.weekday()) % 7)


def snapshot_planner(db: Session, user: User, planner: Planner, *, title: str, description: str, include_routine: bool) -> TemplateData:
    """The planner's structure with dates replaced by (week, weekday). Progress is not included."""
    monday0 = planner.start_date - timedelta(days=planner.start_date.weekday())
    weeks = (planner.end_date - monday0).days // 7 + 1
    if weeks > MAX_WEEKS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Templates can cover at most {MAX_WEEKS} weeks")

    subjects = db.scalars(
        select(Subject).where(Subject.planner_id == planner.id)
        .options(selectinload(Subject.chapters), selectinload(Subject.topics)).order_by(Subject.created_at)
    ).all()
    subject_key: dict[uuid.UUID, str] = {}
    topic_key: dict[uuid.UUID, str] = {}
    t_subjects = []
    for si, s in enumerate(subjects, 1):
        subject_key[s.id] = f"s{si}"
        chapter_key = {c.id: f"s{si}c{ci}" for ci, c in enumerate(s.chapters, 1)}
        topics = []
        for ti, t in enumerate(s.topics, 1):
            topic_key[t.id] = f"s{si}t{ti}"
            topics.append(TTopic(key=topic_key[t.id], title=t.title, chapter_key=chapter_key.get(t.chapter_id), estimated_minutes=t.estimated_minutes))
        t_subjects.append(TSubject(
            key=f"s{si}", name=s.name, color=s.color, priority=s.priority, difficulty=s.difficulty,
            target_hours=float(s.target_hours) if s.target_hours is not None else None,
            chapters=[TChapter(key=chapter_key[c.id], title=c.title) for c in s.chapters], topics=topics,
        ))

    # Roadmap weeks count from the start date; template weeks from that week's Monday. Same numbers.
    goals = db.scalars(select(PlannerWeek).where(PlannerWeek.planner_id == planner.id).order_by(PlannerWeek.week_number)).all()
    tasks = db.scalars(select(StudyTask).where(StudyTask.planner_id == planner.id).order_by(StudyTask.scheduled_date, StudyTask.start_time)).all()
    routine = db.scalars(select(RoutineBlock).where(RoutineBlock.user_id == user.id).order_by(RoutineBlock.order_index)).all() if include_routine else []

    return TemplateData(
        title=title, description=description, planner_type=planner.planner_type, weeks=weeks,
        study_rules=planner.study_rules or "", weekly_hours_target=planner.weekly_hours_target,
        subjects=t_subjects,
        week_goals=[TWeek(week=g.week_number, title=g.title, goal=g.goal) for g in goals if g.week_number <= weeks and (g.title or g.goal)],
        tasks=[
            TTask(
                week=(t.scheduled_date - monday0).days // 7 + 1, day=t.scheduled_date.weekday(), title=t.title, description=t.description,
                start_time=t.start_time, duration_minutes=t.duration_minutes, priority=t.priority,
                subject_key=subject_key.get(t.subject_id), topic_key=topic_key.get(t.topic_id),
            )
            for t in tasks if monday0 <= t.scheduled_date
        ],
        routine=[TRoutineBlock(day_type=b.day_type, start_time=b.start_time, end_time=b.end_time, title=b.title, details=b.details) for b in routine],
    )


def apply_template(db: Session, user: User, data: TemplateData, *, start: date, exam_date: date | None, include_routine: bool) -> tuple[Planner, bool]:
    """Create a new planner from a template. Week 1 begins on the Monday on or after `start`."""
    monday = monday_on_or_after(start)
    end = monday + timedelta(days=7 * data.weeks - 1)
    if exam_date and exam_date < monday:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"The plan starts on Monday {monday:%d %b}; pick an exam date after that")

    planner = Planner(
        user_id=user.id, title=data.title, description=data.description or None, planner_type=data.planner_type,
        generation_method="manual", start_date=monday, end_date=max(end, exam_date or end), exam_date=exam_date,
        status="active", study_rules=data.study_rules, weekly_hours_target=data.weekly_hours_target,
    )
    db.add(planner)
    db.flush()

    subject_ids: dict[str, uuid.UUID] = {}
    topic_ids: dict[str, uuid.UUID] = {}
    topic_subject: dict[str, str] = {}
    for s in data.subjects:
        subject = Subject(planner_id=planner.id, name=s.name, color=s.color, priority=s.priority, difficulty=s.difficulty,
                          target_hours=Decimal(str(s.target_hours)) if s.target_hours is not None else None)
        db.add(subject)
        db.flush()
        subject_ids[s.key] = subject.id
        chapter_ids = {}
        for ci, c in enumerate(s.chapters):
            chapter = Chapter(subject_id=subject.id, title=c.title, order_index=ci)
            db.add(chapter)
            db.flush()
            chapter_ids[c.key] = chapter.id
        for ti, t in enumerate(s.topics):
            topic = Topic(subject_id=subject.id, chapter_id=chapter_ids.get(t.chapter_key or ""), title=t.title,
                          order_index=ti, estimated_minutes=t.estimated_minutes)
            db.add(topic)
            db.flush()
            topic_ids[t.key] = topic.id
            topic_subject[t.key] = s.key

    for w in {w.week: w for w in data.week_goals}.values():
        db.add(PlannerWeek(planner_id=planner.id, week_number=w.week, title=w.title, goal=w.goal))

    for t in data.tasks:
        subject_key = topic_subject.get(t.topic_key or "") or t.subject_key
        db.add(StudyTask(
            planner_id=planner.id, subject_id=subject_ids.get(subject_key or ""), topic_id=topic_ids.get(t.topic_key or ""),
            title=t.title, description=t.description, scheduled_date=monday + timedelta(days=7 * (t.week - 1) + t.day),
            start_time=t.start_time, duration_minutes=t.duration_minutes, priority=t.priority,
        ))

    # A routine is personal, not per planner: only fill it when the student has none yet.
    routine_added = False
    if include_routine and data.routine and not db.scalar(select(RoutineBlock.id).where(RoutineBlock.user_id == user.id).limit(1)):
        for i, b in enumerate(data.routine):
            db.add(RoutineBlock(user_id=user.id, order_index=i, **b.model_dump()))
        routine_added = True
    return planner, routine_added


@lru_cache
def starter_templates() -> dict[str, TemplateData]:
    """Starter templates shipped with StudyMate: plain template files in app/templates_data/."""
    return {p.stem: TemplateData.model_validate_json(p.read_text(encoding="utf-8")) for p in sorted(STARTERS_DIR.glob("*.json"))}
