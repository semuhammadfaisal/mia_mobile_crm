# Database and inventory integrity

## Phase 2 collections

- `masterdatas`: categories, brands, models, variants, conditions, storage capacities, colors, and units. Names are unique within a type using case-insensitive collation.
- `products`: catalog identity, pricing, serialization policy, current quantity, and weighted-average cost.
- `suppliers`: contact profile, approved opening balance, and current payable.
- `purchases`: immutable line snapshots, monetary totals, identifiers, and draft/confirmed/cancelled lifecycle.
- `serializedunits`: unit-level IMEI/serial, acquisition cost, supplier/purchase provenance, status, and history.
- `identifierregistries`: globally unique normalized identifier keys. A single unique index prevents an IMEI from reappearing in IMEI 1, IMEI 2, or serial fields during concurrent requests.
- `stockmovements`: append-only quantity ledger with before/after balances, source, responsible user, reason, and optional actual unit cost.
- `stockadjustments`: approved opening/increase/decrease/damaged adjustment records.
- `suppliertransactions`: append-only payable ledger for opening balances, purchases, payments, and reversals.
- `migrations`: forward-only migration history.

## Invariants

1. Draft purchases do not change products, units, movements, or supplier balances.
2. Confirmation is allowed only from `draft`; cancellation is allowed only from `confirmed`.
3. Every multi-collection inventory workflow runs in a MongoDB transaction.
4. Product quantity never falls below zero.
5. Serialized product quantity equals the number of available unit records after every implemented workflow.
6. Identifier registry records are never reused, including after damage or purchase reversal.
7. Completed purchases and stock/financial ledgers have no delete route. Reversal creates compensating records.
8. Products with stock and suppliers with payables cannot be deactivated.

## Costing

All monetary values are integer PKR minor units (paisa). For non-serialized receipts, the weighted average is:

`new average = round((old quantity × old average + received quantity × effective receipt cost) / new quantity)`

Purchase discount and approved additional cost are allocated proportionally by line value before calculating effective receipt cost. Reversal removes the same allocated receipt cost from remaining inventory value. Quantity reductions and damage retain the current weighted average.

Serialized units store their actual acquisition cost individually. Product-level average cost remains an aggregate navigation/reporting value; unit profitability must use `serializedunits.acquisitionCostMinor`.

## Phase 3 collections

- `customers`: account profile, walk-in flag, opening/receivable balances, active status, notes, audit fields.
- `customerledgers`: append-only customer account entries (opening, sale, payment, payment_reversal, return, refund, adjustment) with resulting balance.
- `sales`: invoice number, customer snapshot, lines with price/discount/tax/cost snapshots, totals, paid/outstanding, payment/sale status, dates, audit/reversal fields.
- `customerpayments`: receipt number, amount, method, allocations to invoices, unallocated amount, posted/reversed status, reversal metadata.
- `expensecategories` / `expenses`: operational expense classification and posted/reversed expense records with compensating edit/reversal ledger entries.
- `returncases`: sale/customer-linked return lines, condition, resolution, refund/replacement, status, and audit fields.
- `warrantycases`: sale/line/product/serialized-unit-linked warranty workflow, status/resolution, replacement/refund metadata.
- `financialledgers`: operational account-direction-amount entries by source/reference/customer/supplier for revenue, receivable, collection, returns, refunds, expenses, inventory cost, and COGS.

## Concurrency

Product documents use optimistic concurrency, while transactions provide snapshot isolation and automatic retry for transient conflicts. Purchase status transitions and product changes occur in the same transaction, preventing double confirmation. Unique indexes on SKU, supplier phone, purchase/sale/receipt/return/warranty/expense numbers, and the identifier registry are the final concurrent-write guard. Sale confirmation and payment allocation validate current outstanding/stock/unit status inside the transaction.

## Reconciliation query concepts

- Quantity reconciliation: sum `stockmovements.quantityChange` by product and compare with `products.stockQuantity`.
- Serialized reconciliation: count units in available stock status and compare with serialized product quantity.
- Supplier reconciliation: sum supplier transaction debits minus credits and compare with `suppliers.payableBalanceMinor`.
- Customer reconciliation: sum `customerledgers.debitMinor - creditMinor` and compare with `customers.receivableBalanceMinor`.
- Sale reconciliation: `totalMinor - paidMinor` aligned with outstanding/allocations and return/refund effects; invoice snapshots remain immutable.
