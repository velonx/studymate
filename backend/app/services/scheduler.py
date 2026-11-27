"""Deterministic timetable generation and validation.

The schedule is computed by plain code rather than a language model so it is
predictable, explainable and always respects the student's limits (daily time,
rest days, dates). `validate_plan` re-checks every task independently of the
generator, so a bug in one can't silently produce an impossible plan.
"""

from datetime import date, datetime, time, timedelta

from app.schemas.generator import DraftTask, Issue, PlanRequest, PlanResult, PlanSummary

WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
PRIORITY_WEIGHT = {"high": 3, "medium": 2, "low": 1}
DIFFICULTY_FACTOR = {"high": 1.25, "medium": 1.0, "low": 0.85}
MIN_CHUNK = 20  # don't schedule sessions shorter than this


def _fmt(d: date) -> str:
    return f"{d.day} {d:%b %Y}"


def _hours(minutes: int) -> str:
    h, m = divmod(minutes, 60)
    return f"{h}h {m}m" if h and m else f"{h}h" if h else f"{m}m"


def study_days(req: PlanRequest, today: date) -> tuple[list[date], date]:
    first = max(req.start_date, today)
    last = min(req.end_date, req.exam_date - timedelta(days=1)) if req.exam_date else req.end_date
    allowed = set(req.study_days)
    days, d = [], first
    while d <= last:
        if WEEKDAYS[d.weekday()] in allowed:
            days.append(d)
        d += timedelta(days=1)
    return days, last


def _round5(n: float) -> int:
    return max(15, int(round(n / 5)) * 5)


def _interleave(req: PlanRequest) -> list[tuple[int, int, int, int]]:
    """Order topics across subjects by priority weight, keeping each subject's own order.

    Returns (subject_index, chapter_index, topic_index, minutes) tuples.
    """
    queues = []
    for si, s in enumerate(req.subjects):
        factor = DIFFICULTY_FACTOR[s.difficulty]
        queues.append([(si, ci, ti, _round5(t.estimated_minutes * factor)) for ci, c in enumerate(s.chapters) for ti, t in enumerate(c.topics)])
    assigned = [0] * len(queues)
    order = []
    while any(queues):
        # The subject that is furthest behind its fair share (minutes / weight) goes next.
        si = min(
            (i for i, q in enumerate(queues) if q),
            key=lambda i: (assigned[i] / PRIORITY_WEIGHT[req.subjects[i].priority], i),
        )
        item = queues[si].pop(0)
        assigned[si] += item[3]
        order.append(item)
    return order


class _Day:
    def __init__(self, day: date, req: PlanRequest):
        self.day = day
        self.req = req
        self.used = 0
        self.sessions = 0

    @property
    def free(self) -> int:
        return self.req.daily_minutes - self.used

    def clock(self) -> time | None:
        start = datetime.combine(self.day, self.req.start_time)
        at = start + timedelta(minutes=self.used + self.sessions * self.req.break_minutes)
        return at.time() if at.date() == self.day else None  # past midnight: leave untimed

    def add(self, minutes: int) -> time | None:
        at = self.clock()
        self.used += minutes
        self.sessions += 1
        return at


def generate_plan(req: PlanRequest, today: date) -> PlanResult:
    days, last_day = study_days(req, today)
    issues: list[Issue] = []
    tasks: list[DraftTask] = []

    revision_count = 0
    if req.exam_date and req.revision_days:
        if len(days) >= req.revision_days * 2:
            revision_count = req.revision_days
        elif days:
            issues.append(Issue(level="warning", message=f"Not enough study days to keep {req.revision_days} revision days before the exam, so none were reserved."))
    learn_days = days[: len(days) - revision_count] if revision_count else days
    revise_days = days[len(days) - revision_count :] if revision_count else []

    # ── Learning sessions ──
    slots = [_Day(d, req) for d in learn_days]
    pointer = 0
    topics_total = sum(len(c.topics) for s in req.subjects for c in s.chapters)
    unscheduled_minutes = 0
    unscheduled_topics = 0
    order = _interleave(req)
    total_learn = sum(item[3] for item in order) or 1
    placed = 0
    for si, ci, ti, minutes in order:
        subject = req.subjects[si]
        topic = subject.chapters[ci].topics[ti]
        remaining, part, placed_any = minutes, 1, False
        while remaining > 0:
            # Spread work evenly: never run ahead of steady progress through the period,
            # but fall behind freely when days are full (the pointer then just keeps filling).
            if slots:
                pointer = max(pointer, min(len(slots) - 1, placed * len(slots) // total_learn))
            while pointer < len(slots) and slots[pointer].free < min(MIN_CHUNK, remaining):
                pointer += 1
            if pointer >= len(slots):
                unscheduled_minutes += remaining
                if not placed_any:
                    unscheduled_topics += 1
                break
            slot = slots[pointer]
            chunk = min(remaining, req.session_minutes, slot.free)
            if 0 < remaining - chunk < MIN_CHUNK and remaining <= slot.free:
                chunk = remaining  # don't leave a tiny tail for another day
            multi = chunk < minutes
            tasks.append(
                DraftTask(
                    scheduled_date=slot.day,
                    start_time=slot.add(chunk),
                    duration_minutes=chunk,
                    title=f"Study: {topic.title}" + (f" (part {part})" if multi else ""),
                    kind="study",
                    priority=subject.priority,
                    subject_index=si,
                    chapter_index=ci,
                    topic_index=ti,
                )
            )
            remaining -= chunk
            placed += chunk
            part += 1
            placed_any = True

    # ── Revision before the exam ──
    by_weight = sorted(range(len(req.subjects)), key=lambda i: -PRIORITY_WEIGHT[req.subjects[i].priority])
    turn = 0
    for n, d in enumerate(revise_days):
        slot = _Day(d, req)
        if n == len(revise_days) - 1:
            mock = min(180, req.daily_minutes)
            tasks.append(DraftTask(scheduled_date=d, start_time=slot.add(mock), duration_minutes=mock, title="Full mock test under exam conditions", kind="mock", priority="high", subject_index=None))
        while slot.free >= MIN_CHUNK and by_weight:
            si = by_weight[turn % len(by_weight)]
            turn += 1
            chunk = min(req.session_minutes, slot.free)
            tasks.append(
                DraftTask(scheduled_date=d, start_time=slot.add(chunk), duration_minutes=chunk, title=f"Revise {req.subjects[si].name}", kind="revision", priority=req.subjects[si].priority, subject_index=si)
            )

    total = sum(t.duration_minutes for t in tasks)
    summary = PlanSummary(
        study_days=len(days),
        learning_days=len(learn_days),
        revision_days=len(revise_days),
        first_day=days[0] if days else None,
        last_day=days[-1] if days else None,
        total_minutes=total,
        capacity_minutes=len(days) * req.daily_minutes,
        topics_total=topics_total,
        topics_scheduled=topics_total - unscheduled_topics,
    )
    if unscheduled_minutes:
        issues.append(
            Issue(
                level="warning",
                message=f"{_hours(unscheduled_minutes)} of study didn't fit before {_fmt(last_day)}"
                + (f" ({unscheduled_topics} topics not scheduled at all)" if unscheduled_topics else "")
                + ". Add daily time, add study days, or move the end date.",
            )
        )
    issues.extend(validate_plan(req, tasks, days, today))
    if days and summary.capacity_minutes and total < summary.capacity_minutes * 0.5 and not unscheduled_minutes:
        issues.append(Issue(level="info", message=f"This plan uses {round(total * 100 / summary.capacity_minutes)}% of your available time, leaving room for catch-up."))
    return PlanResult(tasks=tasks, summary=summary, issues=issues)


def validate_plan(req: PlanRequest, tasks: list[DraftTask], days: list[date], today: date) -> list[Issue]:
    issues: list[Issue] = []
    if not days:
        issues.append(Issue(level="error", message="There are no study days in this date range. Choose more study days or extend the dates."))
    if not any(c.topics for s in req.subjects for c in s.chapters):
        issues.append(Issue(level="error", message="Add at least one topic so there is something to schedule."))
    for s in req.subjects:
        if not any(c.topics for c in s.chapters):
            issues.append(Issue(level="warning", message=f"{s.name} has no topics yet, so it only appears in revision."))

    allowed = set(req.study_days)
    per_day: dict[date, int] = {}
    for t in tasks:
        per_day[t.scheduled_date] = per_day.get(t.scheduled_date, 0) + t.duration_minutes
        if not (req.start_date <= t.scheduled_date <= req.end_date) or t.scheduled_date < today:
            issues.append(Issue(level="error", message=f"“{t.title}” falls outside the plan dates."))
        if WEEKDAYS[t.scheduled_date.weekday()] not in allowed:
            issues.append(Issue(level="error", message=f"“{t.title}” is on a rest day."))
        if req.exam_date and t.scheduled_date >= req.exam_date:
            issues.append(Issue(level="error", message=f"“{t.title}” is scheduled on or after the exam."))
    for d, minutes in per_day.items():
        if minutes > req.daily_minutes:
            issues.append(Issue(level="error", message=f"{_fmt(d)} has {_hours(minutes)} planned, over your {_hours(req.daily_minutes)} daily limit."))
    if any(t.start_time is None for t in tasks):
        issues.append(Issue(level="warning", message="Some sessions would run past midnight, so they have no start time. Try an earlier start time."))
    return issues
