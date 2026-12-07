# Development Status

## Phase 1 — complete

- Modular Express/Mongoose MVC foundation with structured logging and centralized error handling.
- Secure session authentication, bcrypt password hashing, logout, account activation, session invalidation, rate limiting, CSRF, Helmet, validation, and protected routes.
- Configurable backend RBAC with Owner, Manager, Cashier, and Inventory templates.
- User listing/search/filter/pagination, creation, editing, activation/deactivation, role assignment, and administrator password reset.
- Business settings for shop identity/logo/contact/address, PKR currency, invoices, payment methods, discounts, tax, stock threshold, and Asia/Karachi timezone.
- Shared money, dates, pagination, audit, transaction, document-number, permission and validation foundations.
- Responsive EJS/Bootstrap dashboard shell and reusable design components.
- Database initialization, role seed, secure administrator bootstrap, tests, and architecture documentation.

## Phase 2 — complete

- Product master data: categories, brands, models, variants, conditions, storage, colors, and units with lifecycle, search, filters, and pagination.
- Product catalog for new/used phones and serialized/non-serialized accessories, with controlled stock/serialization/deactivation rules.
- Globally unique IMEI/serial registry, format validation, unit statuses, search, provenance, and device history.
- Supplier profiles, approved opening balances, purchase history, payable summaries, payments, and append-only account ledgers.
- Draft/edit/confirm/print/reverse purchase workflows with multi-line entry, identifier capture, discounts, additional costs, payments, and payables.
- Stock overview, low/out-of-stock views, protected valuation, movement history, serialized listing, opening stock, adjustments, and damage handling.
- Replica-set transactions, optimistic concurrency, atomic counters, negative-stock prevention, idempotent confirmation, compensating reversal, and weighted-average costing.
- Forward-only migration runner and Phase 2 permission migration.

## Phase 3 – complete

- Customer accounts: profiles, search/filter, opening balance (approved), notes, active status, purchase/payment/return/warranty history, account statement, and outstanding dues; walk-in cash customers supported without registration; credit sales require identifiable customer.
- POS: fast server-rendered POS with product search, walk-in/registered customer selection, cart lines, serialized-unit selection, quantity/price/discount/tax, payment method/paid/due date/notes, draft and confirm flows. All totals, discounts, stock availability, and payments recalculated and validated on server.
- Sales transaction engine: confirmation runs in MongoDB transaction - creates sale, generates unique invoice number, deducts inventory, updates serialized unit status/history, records actual COGS, creates stock movements, records initial payment/receipt, updates customer receivable and ledger, creates financial ledger entries, and records audit-capable metadata. Prevents negative stock, duplicate invoices, double-selling serialized units, duplicate confirmation, invalid discounts, and concurrent stock conflicts; rolls back on failure.
- Invoices: sales history/list/details, print-friendly A4/browser-printable invoice, search, payment status, customer/product/IMEI details, shop identity/footer. Historical invoice snapshots preserved; current product price changes do not alter invoices. Authorized cancellation/reversal uses compensating workflow (no destructive delete).
- Customer payments/receivables: payment collection, receipts, allocation against outstanding invoices, partial payments, payment history, running balance, outstanding invoice balances, overdue/due-date tracking, customer statement. Configured payment methods supported; no external gateway. Outstanding derived from transaction/ledger records. Over-allocation and duplicate posting prevented. Controlled payment reversals with audit history.
- Expenses: categories, amount/date/method/description/reference, created-by, controlled edit and reversal, history, date/category filters. Expenses included in financial summaries without affecting inventory.
- Returns/warranty: sales returns (full/partial), refunds, replacements, warranty cases/status tracking. Linked to original invoice/customer/product/IMEI-serial. Records reason, condition, quantity, resolution, refund, replacement, staff, status, resolution date. Prevents over-return. Damaged/warranty-held devices not auto-restocked as sellable. Inventory, COGS, revenue, customer balances, refund records, and financial ledger updated consistently by resolution.
- Financial ledger: reusable operational ledger for sales revenue, customer receivables, collections, supplier purchase obligations/payments recorded, sales returns, refunds, expenses, inventory cost, and COGS. Customer collections are not sales revenue; purchases are not immediate operating expenses; dues are not cash received.
- Security/permissions: extra controls for discount approval/override, selling-price override, sale cancellation, refund processing, payment reversal, expense management, cost/profit visibility. Sensitive operations audited/logged where applicable.
- Forward-only migration `003-phase3-pos-finance.js` adds new permission keys to existing role templates.

## Phase 4 �?" complete

- Executive dashboard with date presets/custom range (Asia/Karachi), KPI cards, recent sales/payments, open warranty cases, and role-restricted sensitive indicators.
- Chart.js visualizations: sales trend, gross profit trend, expense trend, sales vs collections, sales by category, top-selling products, payment method distribution, outstanding receivables aging, stock distribution.
- Sales reports: daily/date-range, product-wise, category/brand-wise, staff performance, customer-wise, invoice/sales report, sales return, payment method.
- Inventory reports: current stock, valuation (average cost), serialized inventory, IMEI history, stock movement, low/out, damaged, adjustment.
- Purchase/supplier reports: purchase history, supplier-wise, product-wise, cost history, recorded supplier payment summary, recorded supplier payable summary.
- Customer/receivable reports: customer ledger statements, outstanding balances, overdue receivables, payment collections, receivables aging, credit sales, customer transaction history. Aging buckets: current, 1-30, 31-60, 61-90, 90+, no due date.
- Financial reports: net sales, gross profit estimate, expense/category summary, operating profit estimate, collections summary, recorded payment-method movement summary, receivables summary, returns/refunds summary. Clearly labeled as operational estimates.
- Permission-aware global search across customers, phone numbers, products, SKU, IMEI, serial numbers, invoices, suppliers, purchase references.
- CSV exports and print-friendly reports with filter/permission/date-range respect and spreadsheet formula-injection protection.
- Reporting uses persisted records, aggregation pipelines, selective projections, pagination, bounded limits, and consistent Asia/Karachi date filtering.

## Phase 5 �?" audit/hardening pass (workspace)

- Full-repo audit performed with targeted fixes implemented (not report-only).
- Fixed HTML error responses to include `requestId` (`src/middleware/errorHandler.js`).
- Hardened report query parameter handling for string/ObjectId coercion in `src/services/reportService.js` to reduce NoSQL injection risk.
- Verified upload magic-byte validation exists in settings logo flow; CSRF/authz/rate-limit/session controls reviewed.
- Added deployment/ops artifacts: `ecosystem.config.cjs`, `deploy/nginx.conf.example`, `scripts/backup.sh`, `scripts/restore.sh`.
- Added/updated docs: `docs/DEPLOYMENT.md`, `docs/BACKUP_RESTORE.md`, `docs/TESTING_REPORT.md`, `docs/PRODUCTION_READINESS.md`, `docs/REPORT_CALCULATIONS.md`, `CHANGELOG.md`, README references.
- Data integrity: no production data modified. Reconciliation checks are covered by automated tests on synthetic data; production/staging reconciliation and isolated restore test remain required before go-live.

## Explicitly deferred / external prerequisites

- Statutory double-entry accounting, external payment gateways, automated notification/reminder workflows.
- Production infrastructure provisioning (VPS, HTTPS, managed/replica MongoDB, cron/log monitoring) requires explicit approval/credentials.
- External penetration testing / DAST / SAST and production-scale performance benchmarking not executed in this workspace.

## Operations suite expansion (2026-12-02)

- Added a permission-aware extended operations workspace covering repair jobs, cash shifts, installment plans, trade-ins, branches/warehouses, backup jobs, notification queues, barcode jobs, quotations, purchase orders, reorder planning, stocktakes, loyalty, commissions, balanced accounting journals, gateway settlements, online orders, and offline synchronization queues.
- Every module has unique numbered references, configurable lifecycle statuses, customer/supplier/product/staff links, amounts, scheduling, notes, append-only status history, search/filter/pagination, and audit events.
- Added accounting debit/credit balance enforcement, shift and stocktake variance calculation, installment overpayment prevention, and accepted trade-in IMEI enforcement.
- Added an administrative audit-log viewer.
- Added encrypted TOTP two-factor authentication with self-service enrollment/disable and login enforcement.
- Added an installable PWA manifest, service worker shell caching, and an offline synchronization/conflict workflow.
- Migration `004-operations-suite.js` grants the new operations permissions and was applied to the local database.
- External SMS/WhatsApp/email delivery, payment-provider settlement calls, courier APIs, cloud backup destinations, and true offline transaction replay require provider credentials and deployment-specific configuration; the application now contains the internal queues and reconciliation workflows for those integrations.

## Verification (2026-12-01)

- JavaScript syntax checks passed for application, scripts, migrations, and tests.
- Phase 1 baseline: 6 suites passed, 11 tests passed, 0 failed.
- Phase 2 verification (2026-12-01): 7 suites passed, 19 tests passed, 0 failed. Replica-set tests cover product creation, cost confidentiality, purchase confirmation/reversal, stock increases, duplicate cross-field identifiers, rollback, concurrent confirmation, adjustments, negative-stock prevention, role denial, movement reconciliation, and serialized-unit reconciliation.
- Phase 3 verification (2026-12-01): 8 suites passed, 30 tests passed, 0 failed. Phase 3 replica-set/service tests cover cash sale, partial-payment and credit sale receivables, serialized mobile sale and double-sell prevention, multi-item serialized+accessory invoice, customer payment allocation/over-allocation prevention, concurrent sales and duplicate confirmation prevention, full/partial returns with restock/damaged handling, warranty replacement stock deduction, transaction rollback on confirmation failure, unauthorized financial action denial, and financial/stock reconciliation.
- Phase 4 verification (2026-12-01): 9 suites passed, 37 tests passed, 0 failed. Phase 4 reconciliation tests cover dashboard-sales report parity, customer receivable parity, stock movement reconciliation, serialized in-stock reconciliation, average-cost inventory valuation, profit estimate return/discount handling, and expense/collection reconciliation against persisted records.
- `npm audit`: 0 known vulnerabilities.
- Migrations `001`, `002`, and `003` are forward-only and compatible with the additive Phase 3 schema.

## Route inventory

| Method | Route | Permission |
|---|---|---|
| GET/POST | `/login` | Guest; POST rate-limited |
| POST | `/logout` | Authenticated |
| GET | `/dashboard` | `dashboard.view` |
| GET | `/users` | `users.view` |
| GET/POST | `/users/new`, `/users` | `users.create` |
| GET/PUT | `/users/:id/edit`, `/users/:id` | `users.edit` |
| POST | `/users/:id/reset-password` | `users.manage` |
| GET/PUT | `/roles`, `/roles/:id` | `roles.view` / `roles.manage` |
| GET/PUT | `/settings` | `settings.view` / `settings.manage` |
| GET/POST/PUT | `/inventory/master-data` | `inventory.view` / `inventory.manage` |
| GET/POST/PUT | `/products` | `inventory.view/create/edit` |
| GET/POST/PUT | `/suppliers` | `suppliers.view/create/edit/manage` |
| GET/POST/PUT | `/purchases` | `purchases.view/create/edit` |
| POST | `/purchases/:id/confirm` | `purchases.approve` |
| POST | `/purchases/:id/reverse` | `purchases.cancel` |
| GET | `/inventory/stock`, `/inventory/movements`, `/inventory/serialized` | `inventory.view` |
| GET/POST | `/inventory/adjustments` | `inventory.approve` |
| GET/POST | `/customers`, `/customers/new`, `/customers/:id/edit` | `customers.view/create/edit` |
| GET | `/customers/search` | `sales.view` |
| GET | `/customers/:id` | `customers.view` |
| GET | `/sales`, `/sales/:id`, `/sales/:id/invoice` | `sales.view` |
| GET/POST | `/sales/pos`, `/sales` | `sales.create` |
| GET/PUT | `/sales/:id/edit`, `/sales/:id` | `sales.edit` |
| POST | `/sales/:id/confirm` | `sales.create` |
| POST | `/sales/:id/reverse` | `sales.cancel` |
| GET/POST | `/payments`, `/payments/new`, `/payments/:id` | `customers.view/edit` |
| POST | `/payments/:id/reverse` | `payments.reverse` |
| GET/POST/PUT | `/expenses`, `/expenses/new`, `/expenses/:id/edit` | `expenses.view/create/edit` |
| GET/POST/PUT | `/expenses/categories` | `expenses.manage` |
| POST | `/expenses/:id/reverse` | `expenses.manage` |
| GET/POST | `/returns`, `/returns/new`, `/returns/:id` | `sales.view` / `sales.refund` |
| GET/POST/PUT | `/warranty`, `/warranty/new`, `/warranty/:id` | `sales.view/create/edit` |
| GET | `/reports` | `reports.view` |
| GET | `/reports/sales`, `/reports/sales/by-product`, `/reports/sales/by-brand`, `/reports/sales/by-staff`, `/reports/sales/by-customer`, `/reports/sales/returns`, `/reports/sales/payment-methods` | `reports.view` (`reports.export` for CSV) |
| GET | `/reports/inventory`, `/reports/inventory/serialized`, `/reports/inventory/imei-history`, `/reports/inventory/movements`, `/reports/inventory/damaged`, `/reports/inventory/adjustments` | `reports.view` (`reports.cost_profit` gates sensitive fields) |
| GET | `/reports/purchases`, `/reports/purchases/by-supplier`, `/reports/purchases/by-product`, `/reports/purchases/cost-history`, `/reports/purchases/supplier-payments`, `/reports/purchases/supplier-payables` | `reports.view` |
| GET | `/reports/receivables`, `/reports/receivables/aging`, `/reports/receivables/overdue`, `/reports/receivables/collections`, `/reports/receivables/credit-sales`, `/reports/receivables/customer/:customerId/ledger`, `/reports/receivables/customer/:customerId/history` | `reports.view` |
| GET | `/reports/expenses`, `/reports/financial` | `reports.view` (`reports.cost_profit` gates sensitive financial fields) |
| GET | `/dashboard/charts/:type` | `dashboard.view` |
| GET | `/search` | Authenticated; permission-aware result filtering |
| GET | `/health` | Public, no sensitive details |

## Deployment notes

Production must provide a 32+ character session secret, HTTPS at the proxy, a MongoDB replica set, persistent storage for `public/uploads`, log collection, backups, and an explicit `TRUST_PROXY` value. Phase 1 stores uploaded logos locally; object storage is a future deployment enhancement.
