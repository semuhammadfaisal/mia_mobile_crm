# Financial Business Rules (Phase 3)

## Scope
This is an operational retail financial system, not a complete statutory double-entry accounting platform. The operational financial ledger provides traceability for key business events.

## Ledger accounts
- `sales_revenue` (credit): recognized when a sale is confirmed. Amount is invoice total.
- `customer_receivable` (debit/credit): debit on confirmed credit portion; credit on allocated collections, receivable-reducing returns/refunds, and reversals as appropriate.
- `customer_collection` (debit/credit): debit when cash/payment collected; credit on payment reversal or sale reversal compensation.
- `supplier_payable` / `supplier_payment`: supplier obligations/payments recorded through supplier ledger/transactions (Phase 2) and may be mirrored in operational reporting.
- `sales_return` (debit): value of returned goods/refund impact recorded for return cases.
- `refund` (credit): cash/refund issued to customer.
- `expense` (debit/credit): posted expenses debit; reversals/controlled edits create compensating credits/debits.
- `inventory_cost` (debit/credit): inventory asset movement counterpart to COGS/returns/restocks.
- `cogs` (debit/credit): cost of goods sold at confirmation time; credit on restocked return reversal.

## Rules
- **Collections are not revenue**. Customer payments increase collections/cash and reduce receivable; revenue is recognized by confirmed sale.
- **Purchases are not operating expenses**. Inventory purchases affect inventory/payables; COGS is recognized when sold.
- **Customer dues are not cash received**. Outstanding balances remain receivables until collected.
- **Server authoritative**. Prices, discounts, tax, totals, stock availability, payment allocations, and balances are recalculated/validated server-side.
- **Reversals, not destructive deletes**. Confirmed sales, payments, and expenses use controlled reversal/compensating entries with reason and audit metadata.
- **Returns/warranty**. Damaged or warranty-held units are not automatically returned to sellable stock. Refunds/replacements update stock, COGS/inventory, receivables, customer ledger, and financial ledger consistently.

## Reconciliation
- Stock: `products.stockQuantity` reconciles to sum of `stockmovements.quantityChange` (including opening/adjustments/purchases/sales/returns/warranty movements).
- Serialized: in-stock serialized product quantity reconciles to `SerializedUnit` records with `status=in_stock`.
- Customer receivable: `Customer.receivableBalanceMinor` reconciles to sum of customer ledger debits minus credits for posted entries.
- Sales outstanding: `Sale.outstandingMinor = totalMinor - paidMinor - receivable reductions/refunds as applicable` and must remain non-negative.
- Payment allocation: sum of allocations per payment <= payment amount; allocated amount <= invoice outstanding at time of posting.