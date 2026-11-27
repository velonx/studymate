# Google Play store listing: StudyMate

Copy these into Play Console → **Grow users → Store presence → Main store listing**.
Character limits are Google's; every text below fits.

## App details

| Field | Value |
|---|---|
| App name (max 30) | `StudyMate: Study Planner` |
| Short description (max 80) | `Plan your syllabus, track daily study tasks, review weekly and revise smarter.` |
| Category | Education |
| Tags | Study planner, Education, Productivity |
| Contact email | *your support email (required, shown publicly)* |
| Website | `https://studymate.velonx.in` |
| Privacy policy URL | `https://studymate.velonx.in/privacy` |

## Full description (max 4000)

```
StudyMate turns your syllabus into a calm, day-by-day study plan and keeps you on track until exam day.

PLAN YOUR STUDIES
• Create planners for exams, semesters or new skills
• Add subjects, chapters and topics, or paste your syllabus and let StudyMate split it into topics
• Generate a timetable that fits your free time, study days and exam date, with revision days and a mock test at the end
• Start from a template, or save your own plan as a template and share it with classmates

STAY ON TRACK EVERY DAY
• See today's tasks and tick them off in one tap
• Roadmap view: every week with its goal and progress
• Daily routine: plan study blocks around college or office hours
• Calendar with day and week views; reschedule anything in seconds
• Works offline: your plan stays available and ticks sync when you reconnect

LEARN FROM YOUR WEEK
• Weekly review: what went well, what is still confusing, actual study hours and next week's priorities
• Mistake notebook: record wrong answers, try to recall the explanation, mark them mastered
• Notes and study journal linked to your subjects and topics
• Analytics: study time per day, consistency, streaks and progress by subject

MAKE IT YOURS
• Six themes including Paper Journal, Pastel, Dark Focus and Midnight, plus your own accent colour
• Print or save your plan as a PDF

PRIVATE BY DEFAULT
Your study data is only visible to you. No ads, and we don't sell your data. Download all your data or delete your account at any time from Settings.
```

## Graphics

| Asset | File | Requirement |
|---|---|---|
| App icon | `store/icon-512.png` | 512×512 PNG |
| Feature graphic | `store/feature-graphic-1024x500.png` | 1024×500 PNG/JPG |
| Phone screenshots | `store/screenshots/` (take them with `scripts/screenshots.sh`) | 2–8 images, portrait 1080×1920 or larger |

Good screenshot set (in this order): Dashboard · Roadmap tab · Calendar week · Generate a plan preview · Weekly review · Mistake notebook.

## App content (Policy → App content)

**Privacy policy:** `https://studymate.velonx.in/privacy` (have it reviewed before launch; see DEPLOY.md).

**Ads:** No, the app contains no ads.

**App access:** "All or some functionality is restricted." Give reviewers a working login, e.g. a dedicated reviewer account you create on the live site (not the demo password from the README). If invite codes are on, also give them the code.

**Target audience and content:** ages **13–15, 16–17 and 18+**. Do *not* select under 13: that brings in Google's Families policy requirements, which StudyMate isn't set up for.

**Content rating (IARC questionnaire):** category *Reference, News, or Educational*; answer **No** to violence, sexual content, language, drugs, gambling and user-to-user communication (students can't contact each other). Expected rating: Everyone / PEGI 3.

**Government apps / Financial features / Health:** No.

## Data safety form

| Question | Answer |
|---|---|
| Does your app collect or share user data? | Yes, collects |
| Is all data encrypted in transit? | Yes (HTTPS only) |
| Can users request that data be deleted? | Yes: Settings → Security → Delete account |

Data collected (none of it is *shared* with third parties):

| Data type | Collected | Purpose | Optional? |
|---|---|---|---|
| Personal info → Name | Yes | Account management | Required |
| Personal info → Email address | Yes | Account management | Required |
| App activity → Other user-generated content (plans, tasks, notes, mistakes, reviews, feedback) | Yes | App functionality | Required for the app to work |
| App info and performance (crash logs, diagnostics) | No | — | — |
| Location, contacts, photos, files, messages, health, financial | No | — | — |

Notes for the form:
- When AI syllabus extraction is switched on, pasted syllabus text is sent to the AI provider (NVIDIA by default) to be processed **on StudyMate's behalf**. Under Play's definitions this is a service provider, not "sharing", but disclose it in the privacy policy (already done on `/privacy`).
- If you later add analytics or crash reporting, update this form before releasing.
