# Deployment Guide (Linux VPS)

## Target
- Linux VPS, Node.js 20+, MongoDB replica set or managed MongoDB with replica set/transactions, PM2, Nginx, HTTPS.

## Prerequisites
- DNS pointing to server.
- TLS certificate (Let's Encrypt recommended).
- MongoDB replica set URI with transaction support.
- Persistent disk for `public/uploads` and `backups`.

## Steps
1. **Install runtime**: Node.js 20+, PM2 (`npm i -g pm2`), Nginx, MongoDB tools (`mongodump`, `mongorestore`).
2. **Clone/copy app** to `/var/www/mobile-shop-crm`.
3. **Configure env**: copy `.env.example` to `.env`. Set strong `SESSION_SECRET` (32+ chars), `NODE_ENV=production`, `MONGODB_URI`, `TRUST_PROXY=1` (or appropriate count), `PORT`.
4. **Install deps**: `npm ci --omit=dev`.
5. **Initialize DB**: `npm run db:init` (creates indexes/roles/settings). Create first owner with `npm run init:admin`.
6. **Start app**: `pm2 start ecosystem.config.cjs`; `pm2 save`; configure `pm2 startup`.
7. **Configure Nginx**: use `deploy/nginx.conf.example`, adjust domain/cert paths, `nginx -t`, reload.
8. **HTTPS**: install certbot and obtain cert; renew automatically.
9. **Backups**: configure cron for `scripts/backup.sh` (see `docs/BACKUP_RESTORE.md`).
10. **Health check**: `GET /health` returns `{status:"ok",timestamp}`.

## Graceful shutdown
`src/server.js` handles SIGINT/SIGTERM, closes HTTP server and MongoDB connection. PM2 `kill_timeout` is set in `ecosystem.config.cjs`.

## Rollback
1. Stop new traffic (Nginx maintenance or previous upstream).
2. `pm2 stop mobile-shop-crm`.
3. Deploy previous known-good release.
4. If data migration caused incompatibility, restore verified backup to isolated instance first; only restore production after explicit approval.
5. `pm2 start mobile-shop-crm`, verify `/health`, login, and critical workflows.

## Security notes
- Do not expose MongoDB publicly.
- Restrict file permissions on `.env` and backups.
- Run app as non-root user.
- Keep OS and dependencies updated. Run `npm audit` before releases.