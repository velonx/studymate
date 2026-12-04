"""Create a demo student with a planner so the dashboard has real data.

Usage: python -m app.seed  (login: demo@example.com / studymate123)
"""
import os
import random
from datetime import UTC, datetime, time, timedelta

from sqlalchemy import select

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models import Planner, Profile, StudyTask, Subject, Topic, User, UserPreferences

EMAIL = "demo@example.com"
SYLLABUS = {
    "Operating Systems": ("#FFD66B", ["Process Management", "CPU Scheduling", "Deadlocks", "Memory Management", "File Systems"]),
    "DBMS": ("#BFD8FF", ["ER Model", "SQL", "Normalization", "Transactions", "Indexing"]),
    "Computer Networks": ("#FFB4A8", ["OSI Model", "TCP/IP", "Routing", "Application Layer"]),
}


def run() -> None:
    settings = get_settings()
    # The demo password is public (README), and this script deletes any existing demo user.
    if settings.is_production or (not settings.database_url.startswith("sqlite") and os.getenv("STUDYMATE_ALLOW_SEED") != "1"):
        raise SystemExit("Refusing to seed: this is a production or non-local database. "
                         "Set STUDYMATE_ALLOW_SEED=1 only for a throwaway database.")
    db = SessionLocal()
    if old := db.scalar(select(User).where(User.email == EMAIL)):
        db.delete(old)
        db.commit()

    user = User(email=EMAIL, password_hash=hash_password("studymate123"))
    user.profile = Profile(full_name="Karan Mehra", education_level="undergraduate", course="BTech CSE",
                           semester="5", learning_goal="Complete semester syllabus", onboarding_completed=True)
    user.preferences = UserPreferences(daily_study_target=180)
    db.add(user)
    db.flush()

    today = datetime.now(UTC).date()
    start = today - timedelta(days=24)
    planner = Planner(user_id=user.id, title="BTech Semester 5 Preparation", planner_type="semester",
                      start_date=start, end_date=start + timedelta(days=59), exam_date=start + timedelta(days=60))
    db.add(planner)
    db.flush()

    rng = random.Random(7)
    topics: list[tuple[Subject, Topic]] = []
    for name, (color, titles) in SYLLABUS.items():
        subject = Subject(planner_id=planner.id, name=name, color=color, priority="high" if name == "Operating Systems" else "medium")
        db.add(subject)
        db.flush()
        for i, title in enumerate(titles):
            topic = Topic(subject_id=subject.id, title=title, order_index=i, estimated_minutes=240,
                          status="completed" if i < len(titles) // 2 else "not_started")
            db.add(topic)
            topics.append((subject, topic))
    db.flush()

    kinds = ["Study", "Practice questions:", "Revise"]
    for offset in range(-24, 14):
        day = today + timedelta(days=offset)
        if day.weekday() == 6 and offset != 0:  # rest day, but keep today populated for the demo
            continue
        for slot in range(3):
            subject, topic = topics[(offset + 24 + slot) % len(topics)]
            completed = offset < 0 and not (offset in (-12, -11) or rng.random() < 0.12)
            if offset == 0:
                completed = slot == 0
            db.add(StudyTask(
                planner_id=planner.id, subject_id=subject.id, topic_id=topic.id,
                title=f"{kinds[slot]} {topic.title}", scheduled_date=day, start_time=time(18 + slot),
                duration_minutes=[60, 45, 30][slot], priority=["high", "medium", "low"][slot],
                status="completed" if completed else "pending",
                completed_at=datetime.combine(day, time(14 + slot), tzinfo=UTC) if completed else None,
            ))
    db.commit()
    print(f"Seeded {EMAIL} / studymate123")


if __name__ == "__main__":
    run()
