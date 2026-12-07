# Workflows (Phase 3)

## POS sale (draft)
1. Cashier selects walk-in or registered customer. Credit sales require registered active customer.
2. Adds product lines (search by name/SKU; serialized lines require in-stock unit selection).
3. Sets quantities, prices, line/invoice discounts, tax config, payment method, paid amount, due date, notes.
4. Server validates input, recalculates totals/tax/discounts, checks stock/serialized availability, enforces discount/price permissions.
5. Draft saved with `status=draft`; no stock/financial side effects.

## POS sale (confirm)
Executed in MongoDB transaction:
1. Lock/reload sale draft; reject if not draft (idempotent/duplicate prevention).
2. Revalidate customer, stock, serialized unit status, totals, and payment rules.
3. Deduct non-serialized stock or mark serialized unit sold; create `StockMovement` records.
4. Capture actual COGS (serialized acquisition cost or weighted-average cost).
5. Generate unique invoice number.
6. Update sale to confirmed with paid/outstanding/payment status.
7. Create initial `CustomerPayment` receipt if paid > 0; update customer receivable for outstanding; write `CustomerLedger`/`FinancialLedger`.
8. Commit. Any failure rolls back entire transaction.

## Sale reversal/cancellation
- Draft: mark cancelled.
- Confirmed: compensating transaction only if no completed returns/active warranty conflicts. Restores stock/serialized units, reverses outstanding receivable, reverses initial sale-created receipts, writes compensating stock/financial/customer ledger entries, marks sale cancelled with reason.

## Customer payment
1. Select active non-walk-in customer and outstanding invoices.
2. Enter amount, method, date, allocations. Server validates allocations do not exceed payment or invoice outstanding.
3. Transaction posts receipt, applies allocations to sales, reduces customer receivable, writes customer/financial ledger entries.
4. Reversal restores allocations and balances with reason and compensating ledger entries.

## Expense
1. Select active category, amount, date, method, description/reference.
2. Transaction creates posted expense and expense debit ledger entry.
3. Controlled edit reverses old amount and posts new amount in ledger.
4. Reversal marks expense reversed and posts compensating credit.

## Return case
1. Created from confirmed sale; select sale lines and quantities not exceeding remaining returnable quantity.
2. Capture condition, resolution, refund, replacement details.
3. Transaction: restock only sellable items; damaged/warranty-hold units marked unavailable/damaged, not sellable. Deduct replacement stock if applicable. Update sale returned quantities/status/payment fields. Update customer receivable/ledger and financial ledger (sales return, refund, receivable, COGS/inventory adjustments).

## Warranty case
1. Created from confirmed sale line/serialized unit; status tracked through review/repair/replacement/refund/rejected/closed.
2. Resolution transaction handles replacement stock deduction, refund/receivable adjustments, and serialized unit status/history updates. No automatic sellable restock for defective devices.