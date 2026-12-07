# Architecture

## Overview

The application is a server-rendered Express MVC system. Routes apply authentication, authorization, validation, and CSRF middleware before invoking thin controllers. Controllers coordinate request/response concerns and delegate business rules to services. Services own reusable workflows and use Mongoose models for persistence.

`request → security middleware → route authorization/validation → controller → service → model`

## Directory responsibilities

- `src/config`: environment validation, MongoDB lifecycle, structured logging.
- `src/models`: persistence schemas and indexes.
- `src/services`: authentication, users, settings, roles, audit, transactions, document numbering, catalog, suppliers, purchases, serialized identifiers, and the shared stock engine.
- `src/controllers`: HTTP orchestration only.
- `src/routes`: endpoint definitions and permission boundaries.
- `src/middleware`: sessions/users, CSRF, validation, authorization, uploads, errors, and flash messages.
- `src/validators`: declarative server-side input validation.
- `src/utils`: precise money, pagination, dates, async and error helpers.
- `src/views`: EJS layouts, partials, and screens.
- `public`: versionable browser assets and uploaded shop logos.
- `scripts`, `migrations`, `tests`, `docs`: operations and assurance.

## Security decisions

Passwords use bcrypt with a configurable work factor (12 by default). The application stores only hashes and never returns them in normal queries. Sessions contain only the user ID, session version, and CSRF token; they are server-side MongoDB records with rolling expiry. Cookies are signed, HTTP-only, SameSite=Lax, and Secure in production. A synchronizer token protects every unsafe request. Helmet sets security headers and a restrictive content security policy. Login attempts are rate-limited. A per-user session version invalidates active sessions after password reset, deactivation, or role reassignment.

Permissions follow `resource.action` notation. Every protected route enforces permissions server-side. UI checks only improve usability and are not security controls. Owner has all Phase 1 and planned permissions. Other role templates begin with least-privilege sets.

## Data and consistency

Monetary values must enter business models as integer minor units or Decimal values; the shared `money` utility avoids binary floating-point calculations. `Counter.findOneAndUpdate($inc)` provides atomic sequence allocation. Multi-document workflows use `withTransaction`; production MongoDB therefore must be a replica set. Audit logs are append-only application records.

## Collections

- `users`: identity, bcrypt hash, role, activity state, session version.
- `roles`: role key, label, active state, permission list.
- `settings`: singleton shop/invoice/payment/discount/tax/timezone configuration.
- `auditlogs`: actor, action, entity, changes and request metadata.
- `counters`: atomic document sequences.
- `sessions`: expiring records managed by `connect-mongo`.

Phase 2 adds `masterdatas`, `products`, `suppliers`, `purchases`, `serializedunits`, `identifierregistries`, `stockmovements`, `stockadjustments`, `suppliertransactions`, and `migrations`. See `docs/DATABASE.md` for invariants and reconciliation rules.

## Phase 3 implementation

Phase 3 implements POS, customer accounts, payments/receivables, expenses, returns, and warranty workflows on the Phase 2 foundation. Sales confirmation, payment posting/reversal, expense posting/reversal, return processing, and warranty resolution use MongoDB transactions for multi-document consistency. Stock deductions/restorations go through `StockMovement` records and serialized unit status/history updates; services do not mutate product quantity without corresponding movement/ledger effects. Serialized sales require in-stock selected units and record actual acquisition cost; non-serialized sales use weighted-average/purchase cost snapshot at transaction time. Financial effects are recorded in an operational `FinancialLedger` with compensating reversals rather than destructive deletes.
