# Deploying StudyMate on Vercel from GitHub

The web app is served as static files and the API runs as one Vercel Python function. The database is
Supabase PostgreSQL. Every push to GitHub redeploys.

```
GitHub repo ──push──▶ Vercel ──▶ studymate.velonx.in
                         ├─ static web app (frontend/dist)
                         └─ /api/*  ──▶ api/index.py ──▶ backend/app (FastAPI) ──▶ Supabase (transaction pooler)
a scheduler (cron-job.org or GitHub Actions) ─▶ /api/v1/internal/reminders/run   (sends due reminders)
```

## What you give up compared with a normal server

- **Reminders need a scheduler.** Vercel can't keep a timer running. Something must call the reminder endpoint every few minutes (step 7).
- **Cold starts.** After a quiet spell the first request takes a second or two longer.
- **60-second limit** per API call. AI answers on a slow free model can be slow; the AI wait is capped at 50 s (`AI_TIMEOUT_SECONDS`), and the app falls back to its built-in parser if it's exceeded.
- **Vercel's free Hobby plan is for non-commercial use only.** Fine for a free student beta; check Vercel's terms before charging.
- **Supabase free projects pause after about a week of no use** and must be restored by hand in the dashboard; a paused database takes the whole site down. The scheduler in step 7 touches the database every few minutes, which should keep it active, but check this on Supabase's current terms.

## 1. Put the code on GitHub

```bash
cd studymate            # the project folder; it's already a git repository with one commit
gh repo create studymate --private --source . --push
```

(or create an empty private repository on github.com and `git remote add origin <url> && git push -u origin main`).
Keep the repository **private**: it's your product, and a private repo can still deploy to Vercel.

GitHub Actions starts running tests on the push (Actions tab). Real secrets are never in the repository:
`.env*` files, databases and keys are ignored, and the one example file contains only placeholders.

## 2. Supabase: restore the project and run the migrations

1. If the project is paused, open it in the Supabase dashboard and choose **Restore project**.
2. From **Connect**, copy two addresses and URL-encode the password in each (`#` → `%23`, `,` → `%2C`, `@` → `%40`):
   - **Session pooler** (port 5432): for migrations.
   - **Transaction pooler** (port 6543): for the deployed site.
3. Create the tables, once, from your computer:

   ```bash
   cd backend
   DATABASE_URL='postgresql+psycopg://postgres.<ref>:<encoded-password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require' \
     .venv/bin/alembic upgrade head
   ```

   Afterwards, whenever a change adds a migration: add the session-pooler address as the GitHub repository secret **`MIGRATION_DATABASE_URL`** and run **Actions > Migrate database** (type `migrate`). The deployed site never migrates by itself.

A migration (`lock_down_supabase_public_api`) already closes Supabase's own public web API on every StudyMate table. Don't add policies or grants for `anon` or `authenticated`.

## 3. Create the Vercel project

1. vercel.com > **Add New > Project** > import the GitHub repository.
2. Leave **Framework Preset** as **Other** and **Root Directory** as the repository root. Everything else comes from `vercel.json` (build command, output folder, API routing, security headers) and `.python-version` (3.13).
3. **Environment Variables:** add everything in `.env.vercel.example`, for **Production and Preview**. Every Vercel deployment runs with strict production checks, so a preview without these variables simply refuses to start (or turn preview deployments off). Use a separate Supabase project for previews if you keep them.
   - `SECRET_KEY` and `CRON_SECRET`: generate with `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`.
   - `DATABASE_URL`: the **transaction pooler** address (port 6543).
   - `FRONTEND_ORIGIN`: the address students will use, e.g. `https://studymate.velonx.in`.
4. **Deploy.** When it finishes, open `https://<your-project>.vercel.app/api/health`: it should say `{"status":"ok"}`. Then open the site and sign up (with an invite code if you set `BETA_INVITE_CODES`).

If the build can't find the API: check that `api/index.py` and the root `requirements.txt` exist in the deployed commit, and that Python 3.13 is selected (Project Settings > Build & Development).

## 4. Your domain

Vercel project > **Settings > Domains** > add `studymate.velonx.in` and create the DNS record Vercel shows (a CNAME to the address it gives you). If the domain is on Cloudflare, set the record to **DNS only** (grey cloud). Then set `FRONTEND_ORIGIN` to that address and redeploy.

## 5. Android app

The Android app only needs the final web address: set `host` in `android/twa.config.json`, then follow `android/PLAY_STORE.md`. The `assetlinks.json` file is served from the same site.

## 6. Day-to-day

- Push to `main` → Vercel deploys to production. Push to another branch or open a pull request → Vercel makes a preview.
- **Roll back:** Vercel > Deployments > an older deployment > **Promote to Production**.
- **Logs:** Vercel > the deployment > **Logs**.
- **Update dependencies:** Dependabot opens pull requests weekly; CI must be green before you merge.

## 7. Reminders (needs a scheduler)

The endpoint is `POST https://<your-domain>/api/v1/internal/reminders/run` with the header
`Authorization: Bearer <CRON_SECRET>`. It also accepts GET. Without `CRON_SECRET` set, it doesn't exist. Calling it more often than needed is harmless: each reminder is sent once.

Pick one:

- **cron-job.org (recommended, free, on time).** Create a job: URL as above, every 1 to 5 minutes, method POST, header `Authorization: Bearer <CRON_SECRET>`.
- **GitHub Actions (free, but late and best-effort).** Add repository secrets `APP_URL` (e.g. `https://studymate.velonx.in`) and `CRON_SECRET`. `.github/workflows/reminders.yml` then calls it every 5 minutes. GitHub often starts these 5 to 15 minutes late and switches scheduled runs off after 60 days without repository activity.

Reminders also need `VAPID_PRIVATE_KEY` / `VAPID_PUBLIC_KEY` (generate with `python -m scripts.vapid_keys` in `backend/`). A reminder can arrive up to one scheduler interval late, so use 5 minutes or less.

## Before opening it to students

Same list as `DEPLOY.md` section 2, plus: the privacy page reviewed by someone qualified, password reset and email sending (not built yet), uptime monitoring, and a Supabase backup you can restore (the free plan has none; run `python -m scripts.backup` from a machine with `pg_dump`, or use the Docker route).
