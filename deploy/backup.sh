#!/bin/sh
# Nightly PostgreSQL backup for the production stack (runs in the postgres:17 image so
# pg_dump matches the server version). Same behaviour as backend/scripts/backup.py:
# custom-format dump, verified with pg_restore --list, newest $KEEP kept.
set -eu
KEEP="${KEEP:-14}"
mkdir -p /backups
while true; do
  stamp=$(date -u +%Y%m%d-%H%M%S)
  target="/backups/studymate-$stamp.dump"
  if pg_dump --format=custom --no-owner --file="$target" && pg_restore --list "$target" >/dev/null; then
    echo "Backup written: $target ($(wc -c < "$target") bytes)"
    ls -1t /backups/studymate-*.dump | tail -n +"$((KEEP + 1))" | xargs -r rm --
  else
    echo "BACKUP FAILED at $stamp" >&2
    rm -f "$target"
  fi
  sleep 86400
done
