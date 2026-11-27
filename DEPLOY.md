# Deploying StudyMate

One small Linux server (2 vCPU / 2 GB RAM is plenty for a beta) running Docker Compose:

```
Internet ─▶ Caddy (HTTPS, :443) ─▶ nginx "web" (React build, security headers) ─▶ FastAPI "api" ─▶ PostgreSQL "db"
                                                                                    nightly ─▶ "backup" (pg_dump)
```

Only Caddy publishes ports. The database and API are reachable only inside the Docker network.

## 1. First deploy

1. Point your domain's DNS **A/AAAA record** at the server.
2. Install Docker and the Compose plugin, then copy this repository to the server.
3. Create the production environment file and fill it in:

   ```bash
   cp deploy/.env.production.example deploy/.env
   python3 -c "import secrets; print(secrets.token_urlsafe(48))"   # paste as SECRET_KEY
   python3 -c "import secrets; print(secrets.token_urlsafe(24))"   # paste as POSTGRES_PASSWORD
   ```

   For a closed beta, set `BETA_INVITE_CODES` (comma-separated). Each code can be shared with a group.

   **Task reminders** (optional): generate a key pair with `python -m scripts.vapid_keys` (see the comment in `.env.production.example`) and set `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY` and `VAPID_SUBJECT`. Without them, Settings says reminders aren't switched on. Reminders are sent by a loop inside the API process once a minute, which is another reason to keep one API worker.

4. Start everything:

   ```bash
   docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --build
   ```

   The API runs database migrations on start. Caddy fetches a TLS certificate automatically.

5. Check it: `https://<your domain>/api/health` returns `{"status":"ok"}`, then sign up with an invite code.

The API **refuses to start** in production if `SECRET_KEY` is missing or short, cookies aren't HTTPS-only, the origin isn't `https://`, or the database is SQLite. That's deliberate.

## 1b. Using Supabase (free PostgreSQL) instead of the database container

StudyMate runs on any PostgreSQL. To use a Supabase project:

1. In Supabase, open **Connect** and copy the **Session pooler** details (not the direct connection: that host is IPv6-only and many servers can't reach it). The password needs URL-encoding inside `DATABASE_URL` (`#` becomes `%23`, `,` becomes `%2C`, `@` becomes `%40`).
2. Fill in the **Supabase block** at the bottom of `deploy/.env` (`DATABASE_URL`, plus `PGHOST`, `PGUSER`, `PGPASSWORD` for backups; those three are *not* URL-encoded).
3. Start the stack **without** the local database container:

   ```bash
   docker compose -f deploy/docker-compose.supabase.yml --env-file deploy/.env up -d --build
   ```

   The API creates all tables on start (`alembic upgrade head`). To run migrations by hand from your computer instead: `set -a; . backend/.env.supabase; set +a; cd backend && alembic upgrade head`.

What to know:

- **The public Supabase API is closed on our tables.** Supabase exposes every table in `public` through its own web API and, by default, lets anyone with the project's public "anon" key read and change them. A migration (`lock_down_supabase_public_api`) turns on row-level security and removes those roles' access, for current and future tables. StudyMate never uses that API: the backend connects directly as the table owner. Tables you add later start closed too; do not add policies or grants for `anon` / `authenticated` unless you mean to publish that data.
- **Free projects pause after about a week of no activity** and must be restored by hand in the dashboard. A beta that gets daily use is fine; keep an eye on it during quiet weeks, or upgrade.
- **Free plan limits** (about 500 MB of database, a small number of connections). The API keeps its connection pool small for this reason. Check Supabase's current limits.
- **Backups:** the free plan has no downloadable backups, so the `backup` container in `docker-compose.supabase.yml` dumps the database nightly into the `backups` volume. Copy that volume off the server, and practise a restore.
- **Reminders still need a server that is always on** (see the note on task reminders above): Supabase only replaces the database.
- If the database password has ever been pasted into a chat, ticket or email, reset it in Supabase (**Project Settings > Database**) and update `deploy/.env`.

## 2. Pre-launch checklist

- [ ] `deploy/.env` filled in, readable only by the deploy user (`chmod 600`), never committed
- [ ] `https://` loads with a valid certificate; `http://` redirects to it
- [ ] `/api/health` is OK; `/docs` returns 404 (API docs are off in production)
- [ ] Sign up with an invite code, then without one (should be refused)
- [ ] On a phone: install to the home screen, go offline, tick a task, reconnect, confirm it synced
- [ ] A backup has been written (`docker compose ... logs backup`) **and copied off the server**
- [ ] A restore has been practised once on a scratch database (see below)
- [ ] Privacy notice and terms have been reviewed by someone qualified (the in-app text is a plain-language draft)
- [ ] If students under 18 will use it: confirm how you collect parental consent where your local law requires it

## 3. Backups

The `backup` container writes a verified `pg_dump` every 24 hours to the `backups` volume and keeps the newest 14.

**Copy them off the server.** A backup on the same disk doesn't survive losing the disk. For example, a nightly cron job on another machine:

```bash
rsync -a user@server:/var/lib/docker/volumes/studymate_backups/_data/ ./studymate-backups/
```

Take one by hand at any time, or before an upgrade:

```bash
docker compose -f deploy/docker-compose.prod.yml exec backup \
  sh -c 'pg_dump --format=custom --no-owner --file=/backups/manual-$(date -u +%Y%m%d-%H%M%S).dump'
```

### Restore

```bash
docker compose -f deploy/docker-compose.prod.yml stop api
docker compose -f deploy/docker-compose.prod.yml exec backup \
  pg_restore --clean --if-exists --no-owner --dbname=studymate /backups/studymate-YYYYMMDD-HHMMSS.dump
docker compose -f deploy/docker-compose.prod.yml start api   # migrations bring an older backup up to date
```

Local development uses SQLite: `python -m scripts.backup` and `python -m scripts.restore <file> --yes` in `backend/` (tested in `tests/test_backup.py`).

## 4. Updating

```bash
git pull
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --build
```

Students get the new version on their next visit. The service worker checks for updates on every page load.

**Rollback:** check out the previous commit and run the same command. If that release included a database migration, restore the backup taken before the upgrade.

## 5. Operating notes

- **Logs:** `docker compose -f deploy/docker-compose.prod.yml logs -f api`
- **Beta feedback** from the in-app form is stored in the `feedback` table:
  ```bash
  docker compose -f deploy/docker-compose.prod.yml exec db \
    psql -U studymate -c "select created_at, kind, page, message from feedback order by created_at desc limit 50"
  ```
- **Scaling:** the login rate limiter is in-process, so the API runs one worker. Before adding workers or a second server, move rate limiting to Redis.
- **Security headers** for the web app live in `deploy/security-headers.conf`; `npm run preview` uses the same file, so test policy changes locally first.

## 6. Android app (Google Play)

The Play Store app opens this website, so deploy the site first. Then follow [android/PLAY_STORE.md](android/PLAY_STORE.md). After adding the signing-key fingerprints, run `node android/scripts/sync-assetlinks.mjs`, redeploy, and check `https://$STUDYMATE_DOMAIN/.well-known/assetlinks.json` returns JSON. If you change `STUDYMATE_DOMAIN`, also change `host` in `android/twa.config.json` and publish a new app version.
