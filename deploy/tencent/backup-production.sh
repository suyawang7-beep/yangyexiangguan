#!/usr/bin/env bash
# Run ONLY after approval and after the operator has stopped the service.
# This script never stops/restarts services or changes the live database.
#
# Production usage (only after explicit user approval + stopped service):
#   sudo bash deploy/tencent/backup-production.sh --approved-production
#
# Isolated local drill usage (must NOT target /var/lib/buzhi-production or /opt/buzhi-production):
#   BUZHI_DB_PATH=/tmp/.../island.sqlite \
#   BUZHI_ASSETS_DIR=/tmp/.../assets \
#   BUZHI_CURRENT_DIR=/tmp/.../current \
#   BUZHI_BACKUP_ROOT=/tmp/.../backups \
#   bash deploy/tencent/backup-production.sh --isolated-drill
set -euo pipefail
umask 077

mode="${1:-}"
service="${BUZHI_SERVICE:-buzhi-production.service}"
db="${BUZHI_DB_PATH:-/var/lib/buzhi-production/island.sqlite}"
assets="${BUZHI_ASSETS_DIR:-/var/lib/buzhi-production/assets}"
current="${BUZHI_CURRENT_DIR:-/opt/buzhi-production/current}"
backup_root="${BUZHI_BACKUP_ROOT:-/var/backups/buzhi-production}"
env_file="${BUZHI_ENV_FILE:-/etc/buzhi-production.env}"

if [[ "$mode" == "--approved-production" ]]; then
  state=$(systemctl show "$service" --property=ActiveState --value)
  if [[ "$state" != inactive && "$state" != failed ]]; then
    echo "Refusing backup: service must already be stopped (state=$state)." >&2
    exit 3
  fi
elif [[ "$mode" == "--isolated-drill" ]]; then
  for p in "$db" "$assets" "$current" "$backup_root" "$env_file"; do
    case "$p" in
      /var/lib/buzhi-production*|/opt/buzhi-production*|/var/backups/buzhi-production*|/etc/buzhi-production*)
        echo "Refusing --isolated-drill against production path: $p" >&2
        exit 4
        ;;
    esac
  done
else
  echo 'Requires explicit user approval; pass --approved-production only after approval (or --isolated-drill for sandbox paths).' >&2
  exit 2
fi

test -f "$db" && test -d "$assets" && test -d "$current"
backup="$backup_root/$(date -u +%Y%m%dT%H%M%SZ)-$$"
mkdir -p "$backup"

python3 - "$db" "$backup/island.sqlite" <<'PY'
import pathlib, sqlite3, sys
source = sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri() + '?mode=ro', uri=True)
target = sqlite3.connect(sys.argv[2])
try:
    source.backup(target)
    if target.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
        raise SystemExit('Backup integrity check failed')
    if target.execute('PRAGMA foreign_key_check').fetchall():
        raise SystemExit('Backup foreign key check failed')
finally:
    target.close()
    source.close()
PY

tar -czf "$backup/assets.tar.gz" -C "$assets" .
tar -czf "$backup/code.tar.gz" -C "$current" .
if [[ "$mode" == "--approved-production" ]]; then
  systemctl cat "$service" > "$backup/service.txt"
else
  printf '# isolated-drill service=%s\n' "$service" > "$backup/service.txt"
fi
readlink -f "$current" > "$backup/previous-release.txt"
if [[ -f "$env_file" ]]; then
  cp -p "$env_file" "$backup/production.env"
  chmod 600 "$backup/production.env"
fi
tar -tzf "$backup/assets.tar.gz" > /dev/null
tar -tzf "$backup/code.tar.gz" > /dev/null

files=(island.sqlite assets.tar.gz code.tar.gz service.txt previous-release.txt)
if [[ -f "$backup/production.env" ]]; then
  files+=(production.env)
fi
(cd "$backup" && sha256sum "${files[@]}" > SHA256SUMS && sha256sum -c SHA256SUMS)

# Also bundle a single verifiable archive for off-host transfer and restore-backup.py
archive="$backup.tgz"
tar -czf "$archive" -C "$backup" "${files[@]}" SHA256SUMS
sha256sum "$archive" > "$archive.sha256"

echo "Backup verified: $backup"
echo "Off-host archive: $archive"
echo 'Copy this private backup off-host and verify SHA256SUMS before deployment.'
