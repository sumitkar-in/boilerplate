#!/bin/sh
# Restores a backup into a NEW database, never over an existing one (14.12).
#   restore.sh <backup folder> <new database name> [empty folder for uploads]
# DATABASE_URL names the server; its database is only used to create the new one.
set -eu

: "${DATABASE_URL:?Set DATABASE_URL}"
source_dir="${1:?Give the backup folder}"
name="${2:?Give the name of the new database}"
uploads_to="${3:-}"

case "$name" in
  *[!a-z0-9_]* | [!a-z]*) echo "Use lower case letters, digits and _ for the name" >&2; exit 1 ;;
esac
(cd "$source_dir" && sha256sum -c SHA256SUMS >/dev/null)
if [ -n "$uploads_to" ] && [ -n "$(ls -A "$uploads_to" 2>/dev/null)" ]; then
  echo "The uploads folder $uploads_to is not empty" >&2
  exit 1
fi

# Fails when the database already exists, which is the point.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c "CREATE DATABASE \"$name\""
server="${DATABASE_URL%/*}"
pg_restore --exit-on-error --no-owner --dbname="$server/$name" "$source_dir/db.dump"
if [ -n "$uploads_to" ] && [ -f "$source_dir/uploads.tar.gz" ]; then
  mkdir -p "$uploads_to"
  tar -xzf "$source_dir/uploads.tar.gz" -C "$uploads_to"
fi
echo "Restored into database $name. Point DATABASE_URL at it once you have checked it."
