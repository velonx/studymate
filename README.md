# StudyMate

Your goals. Your schedule. Your learning journey.

A multi-user study planning platform — React + TypeScript frontend, FastAPI + PostgreSQL backend.

## Status (Sprints 1–6: MVP complete, ready for a closed beta)

| Area | State |
| --- | --- |
| Design system | Tokens for 6 themes (Sunny, Paper Journal, Minimal, Pastel, Dark Focus, Midnight), cards, buttons, fields, progress bar/ring, "Mate" owl mascot |
| Auth | Email/password (Argon2id), JWT access + refresh in HTTP-only cookies, CSRF double-submit, rate-limited auth endpoints. Google sign-in wired, enabled once `GOOGLE_CLIENT_ID` is set |
| Onboarding | 4-step wizard: goal → education → availability → theme |
| App shell | Desktop sidebar + top bar; mobile bottom nav; PWA manifest |
| Dashboard | Live from the database: today's tasks (tick to complete), streak, syllabus %, exam countdown, continue-planner, weekly study ring, monthly activity calendar, per-subject progress |
| Data model | users, profiles, user_preferences, planners, subjects, chapters, topics, study_tasks, plan_proposals, notes, mistakes, weekly_reviews (Alembic migrations included) |
| Planners (Sprint 2) | Create, edit, archive/restore and delete (soft) planners; list with syllabus and task progress; exam countdown |
| Syllabus (Sprint 2) | Subjects (colour, priority, difficulty, target hours), optional chapters, and ordered topics (move a topic between chapters; deleting a chapter keeps its topics); paste a list where `# Heading` lines become chapters; click to cycle a topic Not started → In progress → Completed; paste a list to add many topics at once |
| Scheduling (Sprint 2) | Day and week views per planner (`/planner/:id?tab=schedule`) and across all planners (`/calendar`); add, edit, move, complete and delete tasks linked to a subject/topic; missed tasks flagged |
| API (Sprint 2) | `/planners`, `/planners/{id}/subjects`, `/subjects/{id}/chapters`, `/chapters/{id}`, `/subjects/{id}/topics`, `/subjects/{id}/topics/order`, `/topics/{id}`, `/tasks?start&end[&planner_id]`, `/tasks/{id}` — every lookup is scoped to the signed-in student (others' ids return 404) |
| Plan generator (Sprint 3) | `/planner/generate`: 4-step questionnaire (goal and dates → study time and days → subjects with pasted syllabus → review). Prefilled from the student's onboarding preferences; the draft survives a page reload |
| Syllabus extraction (Sprint 3) | Pasted text becomes chapters and topics, which the student edits before scheduling. With `AI_API_KEY` set, an OpenAI-compatible model (NVIDIA by default) structures the text; every topic it returns must appear in the pasted text or it is dropped with a warning, so it can't invent a syllabus. Without a key, or if the AI fails, a rule-based parser handles units, numbered/bulleted lists and comma-separated topics |
| Timetable + validation (Sprint 3) | Plain code, not AI: topics are interleaved by subject priority, scaled by difficulty, split into sessions no longer than the chosen maximum, spread evenly up to the day before the exam, with revision days and a final mock test. A separate validator re-checks daily limits, rest days, dates and the exam day, and flags work that didn't fit |
| Preview & approval (Sprint 3) | The plan is saved as a proposal and shown week by week. Nothing is added to the student's planners until they click Approve, which always creates a new planner (existing ones are never changed). Plans with errors, or out of date by the time they're approved, are refused |
| Notes & Journal (Sprint 4) | `/notes`: notes, revision summaries and reflections, optionally linked to a planner, subject or topic; search, filter by type, pin |
| Mistake Notebook (Sprint 4) | `/mistakes`: question, your answer, correct explanation, source and topic link. The explanation stays hidden until the student tries to recall it; two correct re-attempts in a row mark a mistake mastered |
| Weekly Review (Sprint 4) | `/reviews`: per planner and week, the week's real numbers (tasks and minutes done vs planned, topics studied, overdue tasks, open mistakes), plus a mood rating, what went well, weak topics (stored as topic ids, not free text) and next week's priorities. Numbers are snapshotted when saved |
| Analytics (Sprint 4) | `/analytics`: study time, consistency, on-plan completion and streak tiles; study time per day and by weekday (hover/keyboard tooltips and a table view); per-subject syllabus, time, overdue tasks and open mistakes; suggested next actions |
| Themes (Sprint 5) | Theme Studio adds an accent colour (8 presets or any custom colour); text on the accent switches between ink and white for contrast. `"default"` follows the theme |
| Mobile navigation (Sprint 5) | Phone tab bar (Dashboard, Planner, Calendar, Notes) plus a **More** menu with every other page and Sign out; 40px+ tap targets; safe-area padding for notched phones; working search (planners, topics, tasks, notes, mistakes) in the header and as a phone pop-up |
| PWA (Sprint 5) | Manifest with PNG and maskable icons, app shortcuts and iOS tags; a service worker (`public/sw.js`, production builds only) caches the app shell, assets and fonts, never `/api` responses. "Install app" appears in the sidebar, the More menu and Settings when the browser offers it |
| Offline (Sprint 5) | Dashboard, planners, tasks and the student's profile are saved on the device (7 days). Ticking tasks off works offline: changes queue, survive a reload and sync on reconnect. An unreachable server counts as offline. The saved copy is wiped on sign-out and when a different student signs in |
| Export & import (Sprint 5) | Settings → Your data: download everything as JSON (no password data); import a StudyMate export with a preview first. Import only adds copies, never overwrites, and links that point outside the file are dropped |
| From the HTML planner | **Roadmap** tab: weeks with an editable title and goal, collapsible, tick tasks, week progress. **Study rules** and a **weekly study-hour target** per planner (also on the dashboard). **Daily Routine** page (weekday / Saturday / Sunday time blocks, office-day template). Dashboard **This week's focus** and **Today's routine**. Weekly review **What is still confusing?** and **actual study hours**. **Print / Save as PDF** view of a planner. **Reset progress** (keeps content). **Templates** (Planner → Use a template) |
| Templates | Any student can turn a planner into a template (**Save as template**): subjects, chapters, topics, week goals, tasks stored as week + weekday, rules, hour target and optionally their routine, with no progress. Templates are private; download one as a `.studymate-template.json` file to share, and import files from classmates. Applying a template creates a new planner from any start date. Starter templates are plain files in the same format in `backend/app/templates_data/` (e.g. `mpsedc-12-week.json`), so adding one means exporting a template and dropping the file there. Generated plans get week titles, goals and starter rules automatically |
| Security (Sprint 6) | Dependency audits clean (`pip-audit`, `npm audit`). Production refuses unsafe config (dev secret, non-HTTPS cookies/origin, SQLite). Security headers on the API and a strict CSP on the web app. "Sign out everywhere" revokes all sessions (`session_version`); sign-out needs CSRF; timing-safe login; per-IP and per-account login limits; streamed 10 MB import cap; account deletion with re-confirmation |
| API testing (Sprint 6) | `tests/test_ownership_sweep.py` reads every id route from the OpenAPI schema, has a second student try each one with every method, and asserts nothing succeeds and the owner's full export is unchanged |
| Mobile testing (Sprint 6) | Every page audited at 375px and 768px: no horizontal scroll, no tap target under 24px |
| Backups (Sprint 6) | `python -m scripts.backup` / `scripts.restore` (SQLite or PostgreSQL; verified, rotated, restore needs `--yes` and keeps an undo copy). Production runs a nightly `pg_dump` container (see DEPLOY.md) |
| Deployment (Sprint 6) | `deploy/`: Compose stack with Caddy (automatic HTTPS), nginx, API, PostgreSQL and backups; non-root API image. Step-by-step guide and launch checklist in [DEPLOY.md](DEPLOY.md) | Can use Supabase PostgreSQL instead of the bundled database: `deploy/docker-compose.supabase.yml`, with Supabase's public API locked down by a migration (DEPLOY.md, section 1b).
| Beta (Sprint 6) | Optional invite codes (`BETA_INVITE_CODES`); terms + age confirmation at sign-up; plain-language `/privacy` page; Support page with FAQ and in-app feedback (`feedback` table) |
| Task reminders | Settings → Task reminders: per-device Web Push notifications before every task that has a start time (0–60 min lead, in the student's own timezone), delivered even when the app is closed, including the Android app. A once-a-minute loop in the API marks each reminder sent *before* sending, so a task is never reminded twice; rescheduling re-arms it. Only real push-service hosts are accepted as endpoints, devices are removed when the push service reports them gone and on sign-out, and everything is deleted with the account. Needs `VAPID_*` keys (`python -m scripts.vapid_keys`) |
| AI Study Assistant | `/assistant`: a chat that explains topics, quizzes you and suggests what to do next, using a summary of the planner you pick (progress, today's and overdue tasks, next topics, a few open mistakes; never your email or notes). Read-only: it can't change a plan. Server-side only (`AI_API_KEY`), per-student rate limit (40/hour), role-checked input, student data fenced in `<student_data>` so it can't act as instructions, answers rendered without HTML. Chat lives in the browser tab only and is cleared on sign-out |
| Focus timer | `/focus`: start a countdown (25/45/60/custom) or stopwatch, optionally on one of today's tasks or a subject/topic, and StudyMate records how long you really studied. The server keeps the clock, so a reload, another page or another device shows the same time; paused time isn't counted; a floating timer and the tab title follow you around the app, with a chime and notification when a countdown ends. Finishing can mark the task done. One session at a time (enforced by a database index); forgotten timers are capped (countdown: goal + 10 min, stopwatch: 4 h) and sessions under 30 s aren't saved. Totals, 7/30-day chart, streak, by-subject and recent sessions (deletable); included in the data export and deleted with the account |
| Vercel + GitHub | Deploys from a GitHub repository: the web app as static files and the API as one Vercel function (`api/index.py` → `backend/`), on Supabase PostgreSQL. Serverless-safe: no connection pool, login/assistant limits counted in the database (keys hashed), the visitor's real IP, no background loop. Reminders are triggered by a secret-protected endpoint (`/api/v1/internal/reminders/run`) called by any scheduler. GitHub Actions: tests + audits + build on every push, a manual database-migration job, and an optional 5-minute reminder trigger. Step by step in [DEPLOY-VERCEL.md](DEPLOY-VERCEL.md) |
| Android app | `android/`: Trusted Web Activity for Google Play (package `in.studymate.app`, opens `studymate.velonx.in`). One config file (`android/twa.config.json`), generated icons and store graphics, Digital Asset Links served at `/.well-known/assetlinks.json`. Store texts and data-safety answers in `android/store/listing.md`; release steps in [android/PLAY_STORE.md](android/PLAY_STORE.md) |

## Run locally (no Docker)

```bash
# backend — http://localhost:8000/docs
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt   # runtime + pytest
cp .env.example .env            # set SECRET_KEY
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed    # optional demo: demo@example.com / studymate123
.venv/bin/uvicorn app.main:app --reload --port 8000

# frontend — http://localhost:5173 (proxies /api to :8000)
cd frontend
npm install
npm run dev
```

Local dev uses SQLite by default; set `DATABASE_URL=postgresql+psycopg://…` to use PostgreSQL.

## AI setup (optional)

StudyMate works without any AI key. To turn on AI syllabus extraction with NVIDIA's free API:

1. Create a key at https://build.nvidia.com.
2. Add it to `backend/.env`:

   ```
   AI_API_KEY=nvapi-...
   AI_MODEL=meta/llama-3.3-70b-instruct
   ```

3. Restart the API.

Any OpenAI-compatible chat-completions endpoint works: change `AI_BASE_URL` and `AI_MODEL`. The key is only read by the backend and is never sent to the browser. AI requests are rate-limited (20 per 10 minutes per client).

## Try the installable / offline build

The service worker only runs in production builds:

```bash
cd frontend && npm run build && npm run preview   # http://localhost:4173, API proxied to :8000
```

## Run with Docker

Development stack with PostgreSQL and hot reload:

```bash
docker compose up --build
```

Production: see [DEPLOY.md](DEPLOY.md).

## Tests

```bash
cd backend && .venv/bin/python -m pytest -q        # 100 tests incl. security, ownership sweep, backups, serverless
cd frontend && npm run typecheck && npm run build
```

Dependency audits: `pip-audit -r backend/requirements.txt` and `npm audit --omit=dev` in `frontend/`.

## Security notes

- Tokens never touch JS: `sm_access` / `sm_refresh` are HTTP-only, SameSite=Lax. Set `COOKIE_SECURE=true` behind HTTPS.
- Every state-changing request needs `X-CSRF-Token` matching the `sm_csrf` cookie.
- Ownership is enforced server-side via joins on `user_id`; `tests/test_ownership_sweep.py` checks every id route automatically.
- Tokens carry a session version: "Sign out everywhere" (Settings → Security) invalidates every existing token.
- Production refuses to start with development defaults (`ENVIRONMENT=production` triggers the checks).
- The in-memory rate limiter is per-process; move to Redis before running multiple workers.
- Dependencies are pinned to releases at least two weeks old where a fixed version allows it.
