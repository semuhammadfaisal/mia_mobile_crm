# Report Calculations (Phase 4)

All Phase 4 dashboard metrics and reports are generated from persisted MongoDB records. No mock, fabricated, or random values are used. Financial outputs are **operational estimates, not audited financial statements**.

## Business timezone
- Date-range filters use `Asia/Karachi` via `src/utils/dateRange.js` (Luxon).
- Presets: today, yesterday, this week, this month, last month, this year, custom.
- Day grouping for trends uses `dateToString` with timezone `Asia/Karachi`.

## Core formulas
- **Gross sales / period sales**: sum of `Sale.totalMinor` for sales with status in `confirmed, partially_returned, returned` within range.
- **Discounts**: sum of `Sale.discountMinor + sum(lines.discountMinor)` for included sales.
- **Sales returns/refunds impact**: sum of `ReturnCase.totalRefundMinor` for returns with status in `approved, completed` within range.
- **Net sales**: `max(0, gross sales - returns/refunds impact)`.
- **COGS**: sum of `Sale.costOfGoodsSoldMinor` for included sales.
- **Restocked return COGS**: sum of `line.unitCostMinor * line.quantity` for return lines where `restock=true` on approved/completed returns in range.
- **Adjusted COGS**: `max(0, COGS - restocked return COGS)`.
- **Gross profit estimate**: `net sales - adjusted COGS`.
- **Operating profit estimate**: `gross profit estimate - posted operating expenses`.
- **Collections**: sum of `CustomerPayment.amountMinor` for `status=posted` in range. Collections are not equivalent to sales.
- **Outstanding customer dues**: sum of `Customer.receivableBalanceMinor` for non-walk-in customers (current balance).
- **Supplier payables**: sum of `Supplier.payableBalanceMinor` (current balance).
- **Recorded purchases**: sum of confirmed `Purchase.totalMinor` in range. Inventory purchases are not operating expenses.
- **Inventory valuation**: sum of `Product.stockQuantity * Product.averageCostMinor` for active products, using documented average costing. Not current retail selling price.

## Aging
- Buckets: Current, 1-30, 31-60, 61-90, Over 90, No due date.
- Based on `Sale.outstandingMinor > 0` for statuses `confirmed, partially_returned`.
- If `dueDate` is missing, classified as `No due date` (not overdue).
- Days overdue calculated from due date to current time; <=0 days is Current.

## Reconciliation checks
- Dashboard sales totals match sales report totals (same sale filter and range).
- Customer balances match receivables report (`Customer.receivableBalanceMinor`).
- Stock quantities reconcile with stock movement `quantityChange` sum and resulting quantities.
- Serialized in-stock quantity matches `SerializedUnit.status=in_stock`.
- Inventory valuation follows average cost (`stockQuantity * averageCostMinor`).
- Profit estimates account for returns and discounts.
- Expenses reconcile with posted `Expense.amountMinor` records.
- Collections reconcile with posted `CustomerPayment.amountMinor` records.

## CSV/print
- CSV exports include UTF-8 BOM and protect against spreadsheet formula injection by prefixing cells starting with `=`, `+`, `-`, `@`, tab, or CR.
- Exports respect active filters, permissions, and selected date range.
- Cost/profit/valuation fields are only exported when user has `reports.cost_profit`.