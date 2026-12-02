#!/usr/bin/env bash
# Create and verify a compressed PostgreSQL custom-format backup via Docker Compose.
set -Eeuo pipefail
umask 077

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." && pwd)"
cd "$REPO_ROOT"

OUTPUT_DIR="${1:-.local/backups}"
if [[ "$OUTPUT_DIR" != /* && ! "$OUTPUT_DIR" =~ ^[A-Za-z]:[\\/] ]]; then
  OUTPUT_DIR="${REPO_ROOT}/${OUTPUT_DIR}"
fi
mkdir -p "$OUTPUT_DIR"

if ! docker compose config --quiet >/dev/null; then
  echo "ERROR: docker compose configuration is invalid; no backup was attempted." >&2
  exit 2
fi

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
output_file="${OUTPUT_DIR%/}/xauusd-postgres-${stamp}-$$.dump"
temp_file="$(mktemp "${OUTPUT_DIR%/}/.xauusd-backup.XXXXXX")"
checksum_temp="$(mktemp "${OUTPUT_DIR%/}/.xauusd-checksum.XXXXXX")"
cleanup() {
  rm -f -- "$temp_file" "$checksum_temp"
}
trap cleanup EXIT

printf 'Creating PostgreSQL backup through Docker Compose...\n' >&2
docker compose exec -T postgres sh -ec \
  'exec pg_dump --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --format=custom --no-owner --no-acl' \
  > "$temp_file"

if [[ ! -s "$temp_file" ]]; then
  echo "ERROR: pg_dump produced an empty archive." >&2
  exit 3
fi

# Validate that the archive can be inspected by pg_restore before making it official.
docker compose exec -T postgres pg_restore --list < "$temp_file" >/dev/null
mv -- "$temp_file" "$output_file"

checksum="$(sha256sum "$output_file" | awk '{print $1}')"
printf '%s  %s\n' "$checksum" "$(basename -- "$output_file")" > "$checksum_temp"
mv -- "$checksum_temp" "${output_file}.sha256"
chmod 600 "$output_file" "${output_file}.sha256" 2>/dev/null || true
printf 'Backup verified: %s\nSHA-256: %s\n' "$output_file" "$checksum"
