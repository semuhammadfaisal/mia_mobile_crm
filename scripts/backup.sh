#!/usr/bin/env bash
set -euo pipefail

# Daily MongoDB backup with retention. Configure via env vars or .env.
# Requires mongodump on PATH and MONGODB_URI set.
: "${MONGODB_URI:?MONGODB_URI is required}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAILY="${RETENTION_DAILY:-7}"
RETENTION_WEEKLY="${RETENTION_WEEKLY:-4}"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
DAY="$(date -u +%u)" # 1=Mon ... 7=Sun
mkdir -p "$BACKUP_DIR/daily" "$BACKUP_DIR/weekly" "$BACKUP_DIR/logs"
LOG="$BACKUP_DIR/logs/backup-$TS.log"

{
  echo "[$(date -u +%FT%TZ)] backup start"
  ARCHIVE="$BACKUP_DIR/daily/mobile_shop_crm-$TS.archive.gz"
  mongodump --uri="$MONGODB_URI" --archive="$ARCHIVE" --gzip
  if [ "$DAY" = "7" ]; then
    cp "$ARCHIVE" "$BACKUP_DIR/weekly/mobile_shop_crm-$TS.archive.gz"
  fi
  # Retention
  ls -1t "$BACKUP_DIR/daily"/*.archive.gz 2>/dev/null | tail -n +$((RETENTION_DAILY+1)) | xargs -r rm -f
  ls -1t "$BACKUP_DIR/weekly"/*.archive.gz 2>/dev/null | tail -n +$((RETENTION_WEEKLY+1)) | xargs -r rm -f
  # Verification
  mongorestore --uri="$MONGODB_URI" --archive="$ARCHIVE" --gzip --dryRun --nsInclude='mobile_shop_crm.*' >/dev/null
  echo "[$(date -u +%FT%TZ)] backup ok $ARCHIVE"
} >>"$LOG" 2>&1 || {
  echo "[$(date -u +%FT%TZ)] backup FAILED" >>"$LOG"
  echo "Backup failed. See $LOG" >&2
  exit 1
}