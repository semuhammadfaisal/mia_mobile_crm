# Backup and Restore

## Backup policy (target)
- Daily backups, retain 7 daily and 4 weekly recovery points (when hosting resources permit).
- Backups stored in `./backups/daily` and `./backups/weekly` by default; override with `BACKUP_DIR`.
- Logs written to `./backups/logs/backup-<timestamp>.log`.

## Automated backup
Use `scripts/backup.sh` on Linux:

```bash
export MONGODB_URI="mongodb://..."
export BACKUP_DIR="/var/backups/mobile-shop-crm"
chmod +x scripts/backup.sh
./scripts/backup.sh
```

Cron example (daily 02:15 UTC):
```cron
15 2 * * * cd /var/www/mobile-shop-crm && MONGODB_URI='...' BACKUP_DIR='/var/backups/mobile-shop-crm' ./scripts/backup.sh
```

## Verification
`backup.sh` runs `mongorestore --dryRun --nsInclude='mobile_shop_crm.*'` after dump. Review logs and periodically perform an isolated restore test.

## Isolated restore test
1. Provision an isolated MongoDB instance (never production).
2. Run: `MONGODB_URI='mongodb://isolated...' ./scripts/restore.sh /path/to/archive.gz`.
3. Point a test app instance at restored DB.
4. Verify login, stock quantities, customer balances, invoice totals, and reconciliation reports.
5. Record result in backup log/ops notes.

## Production restore
- Requires explicit approval and a current verified backup.
- Never silently repair or overwrite production data.
- After restore, run reconciliation checks and smoke tests before serving traffic.

## Backup security
- Restrict backup directory permissions to backup/operator user.
- Encrypt backups at rest where infrastructure supports it.
- Do not store backup credentials in source control.