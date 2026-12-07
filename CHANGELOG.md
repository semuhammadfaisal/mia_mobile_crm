# Changelog

## 2026-12-01 - Phase 5 audit/hardening (workspace pass)
- Fixed error handler to include `requestId` in HTML error responses.
- Hardened report service query parameter handling (string/ObjectId coercion) to reduce NoSQL injection risk.
- Added deployment artifacts: `ecosystem.config.cjs`, `deploy/nginx.conf.example`.
- Added backup/restore scripts: `scripts/backup.sh`, `scripts/restore.sh`.
- Added docs: `DEPLOYMENT.md`, `BACKUP_RESTORE.md`, `TESTING_REPORT.md`, `PRODUCTION_READINESS.md`, `REPORT_CALCULATIONS.md`.
- Updated development status and README references.

## 2026-12-01 - Phase 4 dashboard, analytics, reporting
- Executive dashboard with KPIs, date filters, Chart.js visualizations.
- Sales/inventory/purchase/receivable/financial reports with CSV/print.
- Permission-aware global search.
- CSV formula injection protection and Asia/Karachi date-range handling.
- Reconciliation tests and report calculation documentation.

## 2026-12-01 - Phase 3 sales, POS, finance
- Customers, POS, sales, invoices, payments/receivables, expenses, returns, warranty.
- Operational financial ledger and compensating reversals.
- Phase 3 migration and regression tests.

## 2026-12-01 - Phase 2 inventory, suppliers, purchasing
- Master data, products, serialized units, suppliers, purchases, stock movements/adjustments.
- Transactional purchase confirmation/reversal and inventory controls.

## 2026-12-01 - Phase 1 foundation
- Auth, RBAC, users, roles, settings, audit baseline, tests, docs.