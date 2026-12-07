#!/usr/bin/env bash
set -euo pipefail

# Restore MongoDB backup to a target database. TEST IN ISOLATED ENVIRONMENT FIRST.
# Usage: MONGODB_URI="mongodb://..." ./scripts/restore.sh ./backups/daily/file.archive.gz
: "${MONGODB_URI:?MONGODB_URI is required}"
ARCHIVE="${1:?backup archive path required}"
if [ ! -f "$ARCHIVE" ]; then echo "Archive not found: $ARCHIVE" >&2; exit 1; fi

echo "WARNING: This will restore data into the target MongoDB instance."
echo "Never run against production without an isolated verified backup and explicit approval."
echo "Archive: $ARCHIVE"
read -r -p "Type RESTORE to continue: " CONFIRM
if [ "$CONFIRM" != "RESTORE" ]; then echo "Aborted."; exit 1; fi

mongorestore --uri="$MONGODB_URI" --archive="$ARCHIVE" --gzip --drop
echo "Restore completed. Verify application integrity and reconciliation before serving traffic."