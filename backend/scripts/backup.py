"""Back up the StudyMate database, keep the newest N copies, and verify each one.

    python -m scripts.backup                  # into ./backups, keep 14
    python -m scripts.backup --dir /backups --keep 30

SQLite: uses SQLite's online backup API (safe while the app is running), then
runs an integrity check on the copy. PostgreSQL: `pg_dump --format=custom`, then
`pg_restore --list` to prove the archive is readable. Exits non-zero on any failure
so a cron job or container healthcheck notices.
"""

import argparse
import gzip
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy.engine import make_url

from app.core.config import get_settings


def sqlite_path(url: str) -> Path:
    return Path(make_url(url).database or "")


def pg_dsn(url: str) -> str:
    # SQLAlchemy's "postgresql+psycopg://" -> libpq's "postgresql://"
    return make_url(url).set(drivername="postgresql").render_as_string(hide_password=False)


def backup_sqlite(url: str, out_dir: Path, stamp: str) -> Path:
    source = sqlite_path(url)
    if not source.exists():
        raise SystemExit(f"Database file not found: {source}")
    with tempfile.TemporaryDirectory() as tmp:
        copy = Path(tmp) / "copy.db"
        with sqlite3.connect(source) as src, sqlite3.connect(copy) as dst:
            src.backup(dst)
        with sqlite3.connect(copy) as check:
            result = check.execute("PRAGMA integrity_check").fetchone()[0]
        if result != "ok":
            raise SystemExit(f"Integrity check failed on the backup copy: {result}")
        target = out_dir / f"studymate-{stamp}.db.gz"
        with copy.open("rb") as f_in, gzip.open(target, "wb") as f_out:
            shutil.copyfileobj(f_in, f_out)
    return target


def backup_postgres(url: str, out_dir: Path, stamp: str) -> Path:
    target = out_dir / f"studymate-{stamp}.dump"
    subprocess.run(["pg_dump", "--format=custom", "--no-owner", f"--file={target}", pg_dsn(url)], check=True)
    subprocess.run(["pg_restore", "--list", str(target)], check=True, stdout=subprocess.DEVNULL)
    return target


def rotate(out_dir: Path, keep: int) -> list[Path]:
    backups = sorted(out_dir.glob("studymate-*"), key=lambda p: p.name, reverse=True)
    removed = backups[keep:]
    for old in removed:
        old.unlink()
    return removed


def main(argv: list[str] | None = None) -> Path:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dir", default="backups", type=Path)
    parser.add_argument("--keep", default=14, type=int, help="how many backups to keep (default 14)")
    parser.add_argument("--database-url", default=None, help="defaults to DATABASE_URL")
    args = parser.parse_args(argv)

    url = args.database_url or get_settings().database_url
    args.dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    target = backup_sqlite(url, args.dir, stamp) if url.startswith("sqlite") else backup_postgres(url, args.dir, stamp)
    removed = rotate(args.dir, max(1, args.keep))
    print(f"Backup written: {target} ({target.stat().st_size:,} bytes); removed {len(removed)} old backup(s)")
    return target


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as e:
        sys.exit(f"Backup command failed: {e}")
