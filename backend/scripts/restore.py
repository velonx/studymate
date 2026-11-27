"""Restore a StudyMate backup. Destructive: replaces the current database.

    python -m scripts.restore backups/studymate-20261102-030000.db.gz --yes
    python -m scripts.restore backups/studymate-20261102-030000.dump --yes

Stop the API first. For SQLite the current file is kept beside it as
`<name>.before-restore` so a mistaken restore can be undone.
"""

import argparse
import gzip
import shutil
import sqlite3
import subprocess
import sys
from pathlib import Path

from app.core.config import get_settings
from scripts.backup import pg_dsn, sqlite_path


def restore_sqlite(backup: Path, url: str) -> None:
    target = sqlite_path(url)
    staging = target.with_name(target.name + ".restoring")
    opener = gzip.open if backup.suffix == ".gz" else open
    with opener(backup, "rb") as f_in, staging.open("wb") as f_out:
        shutil.copyfileobj(f_in, f_out)
    with sqlite3.connect(staging) as check:
        result = check.execute("PRAGMA integrity_check").fetchone()[0]
    if result != "ok":
        staging.unlink()
        raise SystemExit(f"Backup is damaged ({result}); nothing was changed.")
    if target.exists():
        shutil.copy2(target, target.with_name(target.name + ".before-restore"))
    staging.replace(target)


def restore_postgres(backup: Path, url: str) -> None:
    subprocess.run(["pg_restore", "--clean", "--if-exists", "--no-owner", f"--dbname={pg_dsn(url)}", str(backup)], check=True)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("backup", type=Path)
    parser.add_argument("--yes", action="store_true", help="confirm replacing the current database")
    parser.add_argument("--database-url", default=None, help="defaults to DATABASE_URL")
    args = parser.parse_args(argv)
    if not args.backup.exists():
        raise SystemExit(f"No such backup: {args.backup}")
    if not args.yes:
        raise SystemExit("Restoring replaces the current database. Stop the API, then re-run with --yes.")
    url = args.database_url or get_settings().database_url
    (restore_sqlite if url.startswith("sqlite") else restore_postgres)(args.backup, url)
    print(f"Restored {args.backup}. Run `alembic upgrade head` if the backup predates the latest migrations, then start the API.")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as e:
        sys.exit(f"Restore command failed: {e}")
