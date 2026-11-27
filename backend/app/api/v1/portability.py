"""Export everything a student owns, and import it back as new copies.

Import never overwrites or merges: it adds copies alongside existing data, inside
one transaction, and supports a dry run so the student sees what will be added first.
"""

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.models import Chapter, Mistake, Note, Planner, PlannerTemplate, PlannerWeek, RoutineBlock, StudySession, StudyTask, Subject, Topic, WeeklyReview
from app.schemas.portability import (
    ChapterX,
    ExportFile,
    FocusX,
    ImportCounts,
    ImportResult,
    MistakeX,
    NoteX,
    PlannerX,
    ReviewX,
    RoutineX,
    SubjectX,
    TaskX,
    TopicX,
    WeekX,
)
from app.schemas.templates import TemplateData
from app.services.users import to_me

router = APIRouter(tags=["portability"])
MAX_IMPORT_BYTES = 2 * 1024 * 1024


def _s(v) -> str | None:
    return str(v) if v else None


@router.get("/account/export")
def export_data(user: CurrentUser, db: DbSession):
    planners = db.scalars(
        select(Planner)
        .where(Planner.user_id == user.id, Planner.deleted_at.is_(None))
        .options(selectinload(Planner.subjects).selectinload(Subject.chapters), selectinload(Planner.subjects).selectinload(Subject.topics))
        .order_by(Planner.created_at)
    ).all()
    out_planners = []
    for p in planners:
        tasks = db.scalars(select(StudyTask).where(StudyTask.planner_id == p.id).order_by(StudyTask.scheduled_date, StudyTask.start_time)).all()
        weeks = db.scalars(select(PlannerWeek).where(PlannerWeek.planner_id == p.id).order_by(PlannerWeek.week_number)).all()
        reviews = db.scalars(select(WeeklyReview).where(WeeklyReview.planner_id == p.id, WeeklyReview.user_id == user.id).order_by(WeeklyReview.week_start)).all()
        out_planners.append(
            PlannerX(
                id=str(p.id), title=p.title, description=p.description, planner_type=p.planner_type, status=p.status,
                start_date=p.start_date, end_date=p.end_date, exam_date=p.exam_date,
                study_rules=p.study_rules or "", weekly_hours_target=p.weekly_hours_target,
                weeks=[WeekX(week_number=w.week_number, title=w.title, goal=w.goal) for w in weeks],
                subjects=[
                    SubjectX(
                        id=str(s.id), name=s.name, priority=s.priority, difficulty=s.difficulty, color=s.color,
                        target_hours=float(s.target_hours) if s.target_hours is not None else None,
                        chapters=[ChapterX(id=str(c.id), title=c.title, order_index=c.order_index) for c in s.chapters],
                        topics=[TopicX(id=str(t.id), chapter_id=_s(t.chapter_id), title=t.title, order_index=t.order_index, estimated_minutes=t.estimated_minutes, status=t.status) for t in s.topics],
                    )
                    for s in p.subjects
                ],
                tasks=[
                    TaskX(subject_id=_s(t.subject_id), topic_id=_s(t.topic_id), title=t.title, description=t.description, scheduled_date=t.scheduled_date,
                          start_time=t.start_time, duration_minutes=t.duration_minutes, priority=t.priority, status=t.status, completed_at=t.completed_at)
                    for t in tasks
                ],
                weekly_reviews=[
                    ReviewX(week_start=r.week_start, weak_topic_ids=[str(i) for i in r.weak_topic_ids], went_well=r.went_well, next_week_priorities=r.next_week_priorities,
                            rating=r.rating, confusing=r.confusing or "", actual_minutes=r.actual_minutes, planned_minutes=r.planned_minutes, completed_minutes=r.completed_minutes, tasks_planned=r.tasks_planned, tasks_completed=r.tasks_completed)
                    for r in reviews
                ],
            )
        )
    notes = db.scalars(select(Note).where(Note.user_id == user.id).order_by(Note.created_at)).all()
    mistakes = db.scalars(select(Mistake).where(Mistake.user_id == user.id).order_by(Mistake.created_at)).all()
    routine = db.scalars(select(RoutineBlock).where(RoutineBlock.user_id == user.id).order_by(RoutineBlock.order_index)).all()
    me = to_me(user)
    data = ExportFile(
        exported_at=datetime.now(UTC),
        account={"email": me.email, "profile": me.profile.model_dump(mode="json"), "preferences": me.preferences.model_dump(mode="json")},
        planners=out_planners,
        notes=[NoteX(planner_id=_s(n.planner_id), subject_id=_s(n.subject_id), topic_id=_s(n.topic_id), kind=n.kind, title=n.title, content=n.content, pinned=n.pinned) for n in notes],
        templates=[TemplateData.model_validate(t.data) for t in db.scalars(
            select(PlannerTemplate).where(PlannerTemplate.user_id == user.id).order_by(PlannerTemplate.created_at))],
        focus_sessions=[
            FocusX(started_at=f.started_at, ended_at=f.ended_at, seconds=f.accumulated_seconds, mode=f.mode, planned_minutes=f.planned_minutes, label=f.label,
                   planner_id=_s(f.planner_id), subject_id=_s(f.subject_id), topic_id=_s(f.topic_id))
            for f in db.scalars(select(StudySession).where(StudySession.user_id == user.id, StudySession.status == "finished").order_by(StudySession.started_at))
        ],
        routine=[RoutineX(day_type=b.day_type, start_time=b.start_time, end_time=b.end_time, title=b.title, details=b.details) for b in routine],
        mistakes=[
            MistakeX(planner_id=_s(m.planner_id), subject_id=_s(m.subject_id), topic_id=_s(m.topic_id), question=m.question, my_answer=m.my_answer,
                     correct_explanation=m.correct_explanation, source=m.source, review_status=m.review_status, review_count=m.review_count)
            for m in mistakes
        ],
    )
    filename = f"studymate-export-{datetime.now(UTC):%Y-%m-%d}.json"
    return JSONResponse(data.model_dump(mode="json"), headers={"Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"})


@router.post("/account/import", response_model=ImportResult, dependencies=[Depends(csrf_protect)])
async def import_data(request: Request, user: CurrentUser, db: DbSession, dry_run: bool = True):
    too_big = HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "That file is larger than 2 MB.")
    if int(request.headers.get("content-length") or 0) > MAX_IMPORT_BYTES:
        raise too_big
    # Read in chunks and stop early, so a huge upload can't be held in memory whole.
    chunks, size = [], 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > MAX_IMPORT_BYTES:
            raise too_big
        chunks.append(chunk)
    raw = b"".join(chunks)
    try:
        data = ExportFile.model_validate_json(raw)
    except ValueError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "This isn't a StudyMate export file, or it has been changed.") from None

    counts = ImportCounts()
    warnings: list[str] = []
    planner_map: dict[str, uuid.UUID] = {}
    subject_map: dict[str, uuid.UUID] = {}
    topic_map: dict[str, uuid.UUID] = {}
    subject_planner: dict[str, str] = {}
    topic_subject: dict[str, str] = {}
    dropped_links = 0

    for px in data.planners:
        if px.end_date < px.start_date:
            warnings.append(f"Skipped “{px.title}”: its end date is before its start date.")
            continue
        planner = Planner(id=uuid.uuid4(), user_id=user.id, title=px.title, description=px.description, planner_type=px.planner_type, generation_method="manual",
                          status=px.status, start_date=px.start_date, end_date=px.end_date, exam_date=px.exam_date,
                          study_rules=px.study_rules, weekly_hours_target=px.weekly_hours_target)
        db.add(planner)
        for wx in {w.week_number: w for w in px.weeks}.values():  # one row per week number
            db.add(PlannerWeek(planner_id=planner.id, week_number=wx.week_number, title=wx.title, goal=wx.goal))
        planner_map[px.id] = planner.id
        counts.planners += 1
        for sx in px.subjects:
            subject = Subject(id=uuid.uuid4(), planner_id=planner.id, name=sx.name, priority=sx.priority, difficulty=sx.difficulty, color=sx.color,
                              target_hours=Decimal(str(sx.target_hours)) if sx.target_hours is not None else None)
            db.add(subject)
            subject_map[sx.id] = subject.id
            subject_planner[sx.id] = px.id
            counts.subjects += 1
            chapter_map: dict[str, uuid.UUID] = {}
            for cx in sx.chapters:
                chapter = Chapter(id=uuid.uuid4(), subject_id=subject.id, title=cx.title, order_index=cx.order_index)
                db.add(chapter)
                chapter_map[cx.id] = chapter.id
                counts.chapters += 1
            for tx in sx.topics:
                topic = Topic(id=uuid.uuid4(), subject_id=subject.id, chapter_id=chapter_map.get(tx.chapter_id or ""), title=tx.title,
                              order_index=tx.order_index, estimated_minutes=tx.estimated_minutes, status=tx.status)
                db.add(topic)
                topic_map[tx.id] = topic.id
                topic_subject[tx.id] = sx.id
                counts.topics += 1
        for t in px.tasks:
            # Only keep links that point inside this same planner.
            subject_ok = t.subject_id in subject_map and subject_planner.get(t.subject_id) == px.id
            topic_ok = t.topic_id in topic_map and subject_planner.get(topic_subject.get(t.topic_id, "")) == px.id
            dropped_links += (bool(t.subject_id) and not subject_ok) + (bool(t.topic_id) and not topic_ok)
            db.add(StudyTask(planner_id=planner.id, subject_id=subject_map[t.subject_id] if subject_ok else None, topic_id=topic_map[t.topic_id] if topic_ok else None,
                             title=t.title, description=t.description, scheduled_date=t.scheduled_date, start_time=t.start_time, duration_minutes=t.duration_minutes,
                             priority=t.priority, status=t.status, completed_at=t.completed_at if t.status == "completed" else None))
            counts.tasks += 1
        seen_weeks = set()
        for r in px.weekly_reviews:
            week = r.week_start
            if week in seen_weeks:
                continue
            seen_weeks.add(week)
            db.add(WeeklyReview(user_id=user.id, planner_id=planner.id, week_start=week, weak_topic_ids=[str(topic_map[i]) for i in r.weak_topic_ids if i in topic_map],
                                went_well=r.went_well, next_week_priorities=r.next_week_priorities, rating=r.rating,
                                confusing=r.confusing, actual_minutes=r.actual_minutes, planned_minutes=r.planned_minutes,
                                completed_minutes=r.completed_minutes, tasks_planned=r.tasks_planned, tasks_completed=r.tasks_completed))
            counts.weekly_reviews += 1

    def links(x) -> dict:
        nonlocal dropped_links
        out = {"planner_id": planner_map.get(x.planner_id or ""), "subject_id": subject_map.get(x.subject_id or ""), "topic_id": topic_map.get(x.topic_id or "")}
        dropped_links += sum(1 for k in ("planner_id", "subject_id", "topic_id") if getattr(x, k) and not out[k])
        return out

    for n in data.notes:
        db.add(Note(user_id=user.id, kind=n.kind, title=n.title, content=n.content, pinned=n.pinned, **links(n)))
        counts.notes += 1
    for m in data.mistakes:
        db.add(Mistake(user_id=user.id, question=m.question, my_answer=m.my_answer, correct_explanation=m.correct_explanation, source=m.source,
                       review_status=m.review_status, review_count=m.review_count, **links(m)))
        counts.mistakes += 1

    if data.routine:
        # A routine is one per student: only import it when there isn't one yet, never mix two.
        if db.scalar(select(RoutineBlock.id).where(RoutineBlock.user_id == user.id).limit(1)):
            warnings.append("Your daily routine was kept as it is; the routine in the file was not imported.")
        else:
            for i, b in enumerate(data.routine):
                db.add(RoutineBlock(user_id=user.id, order_index=i, **b.model_dump()))
                counts.routine_blocks += 1

    existing = db.scalar(select(func.count()).select_from(PlannerTemplate).where(PlannerTemplate.user_id == user.id)) or 0
    for tpl in data.templates[: max(0, 50 - existing)]:
        db.add(PlannerTemplate(user_id=user.id, title=tpl.title, description=tpl.description, data=tpl.model_dump(mode="json")))
        counts.templates += 1
    if len(data.templates) > counts.templates:
        warnings.append("Some templates weren't imported because you can keep up to 50.")

    if dropped_links:
        warnings.append(f"{dropped_links} link(s) to subjects or topics that aren't in the file were removed; those items are kept unlinked.")
    if not any(counts.model_dump().values()):
        warnings.append("The file contains no planners, notes or mistakes.")

    if dry_run:
        db.rollback()
    else:
        db.commit()
    return ImportResult(dry_run=dry_run, counts=counts, warnings=warnings)
