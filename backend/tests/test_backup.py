import sqlite3

import pytest

from scripts import backup, restore


def make_db(path, value):
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE IF NOT EXISTS t (v TEXT)")
        db.execute("DELETE FROM t")
        db.execute("INSERT INTO t VALUES (?)", (value,))


def read(path):
    with sqlite3.connect(path) as db:
        return db.execute("SELECT v FROM t").fetchone()[0]


def test_backup_restore_round_trip_and_rotation(tmp_path):
    db_path = tmp_path / "live.db"
    url = f"sqlite:///{db_path}"
    make_db(db_path, "original")
    out = tmp_path / "backups"

    first = backup.main(["--dir", str(out), "--database-url", url, "--keep", "2"])
    assert first.name.endswith(".db.gz")

    make_db(db_path, "changed after backup")
    with pytest.raises(SystemExit, match="--yes"):
        restore.main([str(first), "--database-url", url])  # refuses without confirmation
    assert read(db_path) == "changed after backup"

    restore.main([str(first), "--database-url", url, "--yes"])
    assert read(db_path) == "original"
    assert read(tmp_path / "live.db.before-restore") == "changed after backup"  # undo copy kept

    # Rotation keeps only the newest N.
    for i in range(3):
        (out / f"studymate-20000101-00000{i}.db.gz").write_bytes(b"old")
    backup.main(["--dir", str(out), "--database-url", url, "--keep", "2"])
    assert len(list(out.glob("studymate-*"))) == 2


def test_restore_rejects_a_damaged_backup(tmp_path):
    db_path = tmp_path / "live.db"
    make_db(db_path, "keep me")
    bad = tmp_path / "studymate-bad.db"
    bad.write_bytes(b"this is not a database")
    with pytest.raises((SystemExit, sqlite3.DatabaseError)):
        restore.main([str(bad), "--database-url", f"sqlite:///{db_path}", "--yes"])
    assert read(db_path) == "keep me"
