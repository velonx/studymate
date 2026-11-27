"""Ready-made daily routine for students who study around an office job or internship."""

from datetime import time

OFFICE_DAY_ROUTINE: list[dict] = [
    {"day_type": "weekday", "start_time": time(7, 0), "end_time": time(7, 45), "title": "Morning recall", "details": "Revise yesterday's notes; flashcards; definitions."},
    {"day_type": "weekday", "start_time": time(9, 30), "end_time": time(18, 30), "title": "Internship / office", "details": "Focus on work. Optional 5–10 MCQs during a genuine break."},
    {"day_type": "weekday", "start_time": time(18, 30), "end_time": time(19, 30), "title": "Travel, food, rest", "details": "Recover before study; don't start immediately if tired."},
    {"day_type": "weekday", "start_time": time(19, 30), "end_time": time(20, 15), "title": "Study block 1", "details": "Learn one topic; write a concise explanation in your own words."},
    {"day_type": "weekday", "start_time": time(20, 15), "end_time": time(20, 25), "title": "Break", "details": "Walk, stretch, drink water."},
    {"day_type": "weekday", "start_time": time(20, 25), "end_time": time(21, 10), "title": "Study block 2", "details": "Second subject or topic continuation."},
    {"day_type": "weekday", "start_time": time(21, 10), "end_time": time(21, 30), "title": "Question practice", "details": "10–15 MCQs / output questions; record mistakes."},
    {"day_type": "saturday", "start_time": None, "end_time": None, "title": "Weakest subject", "details": "90 minutes: learn and catch up."},
    {"day_type": "saturday", "start_time": None, "end_time": None, "title": "Second subject", "details": "60 minutes."},
    {"day_type": "saturday", "start_time": None, "end_time": None, "title": "MCQ practice", "details": "45 minutes: 40–50 MCQs."},
    {"day_type": "saturday", "start_time": None, "end_time": None, "title": "Update notes", "details": "20 minutes."},
    {"day_type": "sunday", "start_time": None, "end_time": None, "title": "Timed mock / sectional test", "details": "90 minutes."},
    {"day_type": "sunday", "start_time": None, "end_time": None, "title": "Analyse every error", "details": "60 minutes; add them to the Mistake Notebook."},
    {"day_type": "sunday", "start_time": None, "end_time": None, "title": "Weekly revision", "details": "45 minutes."},
    {"day_type": "sunday", "start_time": None, "end_time": None, "title": "Plan next week", "details": "15 minutes; fill in your Weekly Review."},
]
