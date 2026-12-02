#!/usr/bin/env bash
# Restore a custom-format backup into an existing, empty target database only.
set -Eeuo pipefail

usage() {
  cat >&2 <<'EOF'
Usage:
  CONFIRM_RESTORE=YES bash scripts/db/restore_postgres.sh <backup.dump> <empty-target-database>

Safety requirements:
  - Run from this repository or any directory; Docker Compose is resolved from the script location.
  - The target database must already exist and contain no user objects.
  - The target name is restricted to [A-Za-z0-9_-] to avoid SQL identifier injection.
  - The command never drops or cleans objects from a non-empty database.
EOF
}

if [[ $# -ne 2 ]]; then usage; exit 2; fi
if [[ "${CONFIRM_RESTORE:-}" != "YES" ]]; then
  echo "ERROR: restore is destructive to the target database. Set CONFIRM_RESTORE=YES after verifying the target." >&2
  usage
  exit 2
fi

BACKUP_INPUT="$1"
TARGET_DB="$2"
if [[ ! "$TARGET_DB" =~ ^[A-Za-z0-9_][A-Za-z0-9_-]{0,62}$ ]]; then
  echo "ERROR: invalid target database name." >&2
  exit 2
fi
if [[ ! -f "$BACKUP_INPUT" || ! -s "$BACKUP_INPUT" ]]; then
  echo "ERROR: backup file does not exist or is empty." >&2
  exit 2
fi
BACKUP_FILE="$(cd -- "$(dirname -- "$BACKUP_INPUT")" && pwd)/$(basename -- "$BACKUP_INPUT")"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." && pwd)"
cd "$REPO_ROOT"

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  expected="$(awk 'NR == 1 { print $1 }' "${BACKUP_FILE}.sha256")"
  actual="$(sha256sum "$BACKUP_FILE" | awk '{print $1}')"
  if [[ ! "$expected" =~ ^[a-fA-F0-9]{64}$ || "$actual" != "$expected" ]]; then
    echo "ERROR: backup SHA-256 verification failed." >&2
    exit 3
  fi
fi

docker compose config --quiet >/dev/null
docker compose exec -T postgres pg_restore --list < "$BACKUP_FILE" >/dev/null

# The target name has been regex-validated before interpolation into SQL.
docker compose exec -T -e RESTORE_TARGET_DB="$TARGET_DB" postgres sh -ec '
  exists="$(psql -U "$POSTGRES_USER" -d postgres -Atqc "SELECT 1 FROM pg_database WHERE datname = '\''${RESTORE_TARGET_DB}'\''")"
  if [ "$exists" != "1" ]; then
    echo "ERROR: target database does not exist; create a dedicated empty database first." >&2
    exit 4
  fi
  object_count="$(psql -U "$POSTGRES_USER" -d "$RESTORE_TARGET_DB" -Atqc "SELECT (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname NOT IN ('\''pg_catalog'\'', '\''information_schema'\'') AND c.relkind IN ('\''r'\'', '\''p'\'', '\''v'\'', '\''m'\'', '\''S'\'', '\''f'\'')) + (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname NOT IN ('\''pg_catalog'\'', '\''information_schema'\'')) + (SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname NOT IN ('\''pg_catalog'\'', '\''information_schema'\'') AND t.typtype IN ('\''c'\'', '\''d'\'', '\''e'\'', '\''m'\'', '\''r'\''))")"
  extra_schema_count="$(psql -U "$POSTGRES_USER" -d "$RESTORE_TARGET_DB" -Atqc "SELECT count(*) FROM pg_namespace WHERE nspname NOT IN ('\''pg_catalog'\'', '\''information_schema'\'', '\''public'\'')")"
  if [ "$object_count" != "0" ] || [ "$extra_schema_count" != "0" ]; then
    echo "ERROR: target database is not empty. Restore was not started." >&2
    exit 5
  fi
  echo "Target database passed empty-target checks."
'

printf 'Restoring %s into empty database %s...\n' "$BACKUP_FILE" "$TARGET_DB" >&2
docker compose exec -T -e RESTORE_TARGET_DB="$TARGET_DB" postgres sh -ec \
  'exec pg_restore --exit-on-error --no-owner --no-privileges --dbname="$RESTORE_TARGET_DB"' \
  < "$BACKUP_FILE"

revision="$(docker compose exec -T -e RESTORE_TARGET_DB="$TARGET_DB" postgres sh -ec \
  'psql -U "$POSTGRES_USER" -d "$RESTORE_TARGET_DB" -Atqc "SELECT version_num FROM alembic_version ORDER BY version_num DESC LIMIT 1"')"
printf 'Restore completed. Alembic revision: %s\n' "${revision:-unknown}"
