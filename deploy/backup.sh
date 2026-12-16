#!/bin/sh
# Backup do banco: um arquivo .sql.gz por dia em /backups (guarda KEEP_DAYS dias) e, se
# RCLONE_REMOTE estiver definido (ex.: oci:cf-backups), uma cópia fora da VM.
# `sh backup.sh` faz um backup agora; `sh backup.sh loop` faz um por dia, às 3h (horário UTC 6h).
set -eu

run_backup() {
  file="/backups/cf-$(date -u +%Y-%m-%dT%H%M).sql.gz"
  pg_dump --no-owner --no-privileges | gzip -9 > "$file.tmp"
  mv "$file.tmp" "$file"
  find /backups -name 'cf-*.sql.gz' -mtime "+${KEEP_DAYS:-14}" -delete
  echo "backup ok: $file ($(du -h "$file" | cut -f1))"
  if [ -n "${RCLONE_REMOTE:-}" ]; then
    command -v rclone >/dev/null 2>&1 || apk add --no-cache rclone >/dev/null
    rclone --config /config/rclone/rclone.conf copy "$file" "$RCLONE_REMOTE" && echo "cópia externa ok"
  fi
}

if [ "${1:-}" != "loop" ]; then
  run_backup
  exit 0
fi

while true; do
  run_backup || echo "backup FALHOU" >&2
  now=$(date -u +%s)
  next=$(date -u -d "$(date -u +%Y-%m-%d) 06:00" +%s 2>/dev/null || echo $((now + 86400)))
  [ "$next" -le "$now" ] && next=$((next + 86400))
  sleep $((next - now))
done
