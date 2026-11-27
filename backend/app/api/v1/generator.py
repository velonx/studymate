"""Sprint 3: AI-assisted plan generation.

Flow: questionnaire -> (optional) AI syllabus extraction -> deterministic timetable
-> validation -> preview -> explicit approval. Nothing is written to the student's
planners until they approve, and approving always creates a *new* planner, so an
existing schedule is never overwritten.
"""

import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.core.config import get_settings
from app.core.rate_limit import RateLimiter
from app.models import Chapter, PlanProposal, Planner, PlannerWeek, StudyTask, Subject, Topic, User
from app.schemas.generator import PlanRequest, PlanResult, ProposalOut, SyllabusParseIn, SyllabusParseOut
from app.services.ai_client import ai_enabled
from app.services.scheduler import generate_plan, study_days, validate_plan
from app.services.syllabus import extract_syllabus

router = APIRouter(tags=["generator"])
write = [Depends(csrf_protect)]
# AI calls cost the operator money and time; keep a per-client ceiling.
ai_limiter = RateLimiter(limit=20, window_seconds=600)

TASK_NOTES = {
    "revision": "Revision: go back over notes, formulas and the mistakes you made on this subject.",
    "mock": "Attempt a full past paper or mock test in exam conditions, then review every mistake.",
}


def default_rules(req: PlanRequest) -> str:
    """Starter study rules from the student's own answers; they can edit them on the Roadmap tab."""
    days = ", ".join(d[:3] for d in req.study_days)
    rules = [
        f"Study about {req.daily_minutes // 60}h {req.daily_minutes % 60:02d}m on {days}, starting around {req.start_time:%H:%M}.",
        f"Keep sessions to {req.session_minutes} minutes with a {req.break_minutes}-minute break between them.",
        "For each topic: understand → write short notes → practise questions → revise after 1, 3 and 7 days.",
        "If you miss a day, move the task to your next free day instead of doubling up.",
    ]
    if req.exam_date and req.revision_days:
        rules.append(f"The last {req.revision_days} study days before the exam are for revision and a full mock test.")
    return "\n".join(rules)


def roadmap_weeks(req: PlanRequest, result: PlanResult) -> dict[int, tuple[str, str]]:
    """Name each week after what it covers, like a hand-made roadmap ("Java & DBMS")."""
    weeks: dict[int, list] = {}
    for t in result.tasks:
        weeks.setdefault((t.scheduled_date - req.start_date).days // 7 + 1, []).append(t)
    out = {}
    for n, tasks in sorted(weeks.items()):
        study = [t for t in tasks if t.kind == "study"]
        if not study:
            out[n] = ("Revision & mock test", "Revise every subject, attempt a full mock test, and review each mistake.")
            continue
        minutes: dict[int, int] = {}
        for t in study:
            minutes[t.subject_index] = minutes.get(t.subject_index, 0) + t.duration_minutes
        names = [req.subjects[i].name for i, _ in sorted(minutes.items(), key=lambda kv: -kv[1])]
        title = " & ".join(names[:2]) + (f" + {len(names) - 2} more" if len(names) > 2 else "")
        topics = list(dict.fromkeys(
            req.subjects[t.subject_index].chapters[t.chapter_index].topics[t.topic_index].title
            for t in study if t.chapter_index is not None and t.topic_index is not None
        ))
        goal = "Cover " + ", ".join(topics[:4]) + (f" and {len(topics) - 4} more" if len(topics) > 4 else "") + "."
        if len(study) < len(tasks):
            goal += " Start revising before the exam."
        out[n] = (title[:160], goal[:2000])
    return out


def _today(user: User):
    return datetime.now(ZoneInfo(user.profile.timezone)).date()


def _owned_proposal(db, user: User, proposal_id: uuid.UUID) -> PlanProposal:
    proposal = db.get(PlanProposal, proposal_id)
    if not proposal or proposal.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Plan not found")
    return proposal


def _out(p: PlanProposal) -> ProposalOut:
    result = PlanResult.model_validate(p.result)
    return ProposalOut(
        id=p.id,
        status=p.status,
        created_at=p.created_at,
        planner_id=p.planner_id,
        request=PlanRequest.model_validate(p.request),
        result=result,
        can_approve=p.status == "pending" and not result.has_errors,
    )


class AIStatus(BaseModel):
    ai_enabled: bool
    model: str | None


@router.get("/ai/status", response_model=AIStatus)
def ai_status(user: CurrentUser):
    return AIStatus(ai_enabled=ai_enabled(), model=get_settings().ai_model if ai_enabled() else None)


@router.post("/ai/syllabus/parse", response_model=SyllabusParseOut, dependencies=[*write, Depends(ai_limiter)])
def parse_syllabus(body: SyllabusParseIn, user: CurrentUser):
    return extract_syllabus(body.text, body.subject)


@router.post("/plan-proposals", response_model=ProposalOut, status_code=201, dependencies=write)
def create_proposal(body: PlanRequest, user: CurrentUser, db: DbSession):
    result = generate_plan(body, _today(user))
    proposal = PlanProposal(user_id=user.id, request=body.model_dump(mode="json"), result=result.model_dump(mode="json"))
    db.add(proposal)
    db.commit()
    db.refresh(proposal)
    return _out(proposal)


@router.get("/plan-proposals/{proposal_id}", response_model=ProposalOut)
def get_proposal(proposal_id: uuid.UUID, user: CurrentUser, db: DbSession):
    return _out(_owned_proposal(db, user, proposal_id))


@router.post("/plan-proposals/{proposal_id}/discard", status_code=204, dependencies=write)
def discard_proposal(proposal_id: uuid.UUID, user: CurrentUser, db: DbSession):
    proposal = _owned_proposal(db, user, proposal_id)
    if proposal.status == "pending":
        proposal.status = "discarded"
        db.commit()


class ApproveOut(BaseModel):
    planner_id: uuid.UUID


@router.post("/plan-proposals/{proposal_id}/approve", response_model=ApproveOut, dependencies=write)
def approve_proposal(proposal_id: uuid.UUID, user: CurrentUser, db: DbSession):
    proposal = _owned_proposal(db, user, proposal_id)
    if proposal.status != "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, f"This plan was already {proposal.status}.")
    req = PlanRequest.model_validate(proposal.request)
    result = PlanResult.model_validate(proposal.result)
    # Re-check against today's date: a preview left open overnight may now schedule the past.
    today = _today(user)
    days, _ = study_days(req, today)
    if result.has_errors or any(i.level == "error" for i in validate_plan(req, result.tasks, days, today)):
        raise HTTPException(status.HTTP_409_CONFLICT, "This plan is out of date or has problems. Generate it again before approving.")

    planner = Planner(
        user_id=user.id,
        title=req.title,
        description=req.description,
        planner_type=req.planner_type,
        generation_method="ai",
        start_date=req.start_date,
        end_date=req.end_date,
        exam_date=req.exam_date,
        status="active",
        study_rules=default_rules(req),
        weekly_hours_target=max(1, min(100, round(req.daily_minutes * len(req.study_days) / 60))),
    )
    db.add(planner)
    db.flush()

    subject_ids: list[uuid.UUID] = []
    topic_ids: dict[tuple[int, int, int], uuid.UUID] = {}
    for si, s in enumerate(req.subjects):
        subject = Subject(planner_id=planner.id, name=s.name, color=s.color, priority=s.priority, difficulty=s.difficulty)
        db.add(subject)
        db.flush()
        subject_ids.append(subject.id)
        order = 0
        chapter_order = 0
        for ci, c in enumerate(s.chapters):
            chapter_id = None
            if c.title:
                chapter = Chapter(subject_id=subject.id, title=c.title, order_index=chapter_order)
                chapter_order += 1
                db.add(chapter)
                db.flush()
                chapter_id = chapter.id
            for ti, t in enumerate(c.topics):
                topic = Topic(subject_id=subject.id, chapter_id=chapter_id, title=t.title, estimated_minutes=t.estimated_minutes, order_index=order)
                order += 1
                db.add(topic)
                db.flush()
                topic_ids[(si, ci, ti)] = topic.id

    for t in result.tasks:
        db.add(
            StudyTask(
                planner_id=planner.id,
                subject_id=subject_ids[t.subject_index] if t.subject_index is not None else None,
                topic_id=topic_ids.get((t.subject_index, t.chapter_index, t.topic_index)) if t.topic_index is not None else None,
                title=t.title,
                description=TASK_NOTES.get(t.kind),
                scheduled_date=t.scheduled_date,
                start_time=t.start_time,
                duration_minutes=t.duration_minutes,
                priority=t.priority,
            )
        )
    for week_number, (title, goal) in roadmap_weeks(req, result).items():
        db.add(PlannerWeek(planner_id=planner.id, week_number=week_number, title=title, goal=goal))
    proposal.status = "approved"
    proposal.planner_id = planner.id
    db.commit()
    return ApproveOut(planner_id=planner.id)
