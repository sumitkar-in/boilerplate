#!/bin/sh
# Backs up the database, and the local upload folder when given, into BACKUP_DIR/<UTC time>/ (14.11).
# Needs pg_dump and pg_restore of the server's major version. Backups hold personal data: keep them private.
set -eu
umask 077

: "${DATABASE_URL:?Set DATABASE_URL}"
BACKUP_DIR="${BACKUP_DIR:-backups}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"

stamp=$(date -u +%Y%m%dT%H%M%SZ)
work="$BACKUP_DIR/.partial-$stamp"
mkdir -p "$work"
trap 'rm -rf "$work"' EXIT

pg_dump --format=custom --file="$work/db.dump" "$DATABASE_URL"
pg_restore --list "$work/db.dump" >/dev/null
if [ -n "${UPLOADS_DIR:-}" ]; then
  tar -czf "$work/uploads.tar.gz" -C "$UPLOADS_DIR" .
fi
(cd "$work" && sha256sum -- * >SHA256SUMS)
mv "$work" "$BACKUP_DIR/$stamp"

# Old backups go only after a new one is complete.
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name '20*Z' -mtime +"$BACKUP_KEEP_DAYS" -exec rm -rf {} +
echo "Backup written to $BACKUP_DIR/$stamp"
