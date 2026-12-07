const reportService = require('../services/reportService');
const { sendCsv } = require('../utils/csv');
const { rangeFromQuery } = require('../utils/dateRange');
const ExpenseCategory = require('../models/ExpenseCategory');
const Supplier = require('../models/Supplier');

function denyCost(req, res) {
  if ((req.user.role.permissions || []).includes('reports.cost_profit')) return false;
  res.status(403).render('errors/error', { title: 'Forbidden', code: 403, message: 'You do not have permission to view cost/profit data.', requestId: req.id });
  return true;
}

async function index(req, res) {
  res.render('reports/index', { title: 'Reports', breadcrumbs: [{ label: 'Reports' }] });
}

async function sales(req, res) {
  const data = await reportService.salesReport(req.query);
  if (req.query.export === 'csv') {
    if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden');
    return sendCsv(res, `sales-${data.range.startISO}-${data.range.endISO}.csv`, [
      { label: 'Invoice', key: 'invoiceNumber' }, { label: 'Date', value: r => new Date(r.saleDate).toISOString() }, { label: 'Customer', value: r => r.customerSnapshot?.name || '' },
      { label: 'Status', key: 'status' }, { label: 'Payment', key: 'paymentStatus' }, { label: 'Total', key: 'totalMinor' }, { label: 'Paid', key: 'paidMinor' }, { label: 'Outstanding', key: 'outstandingMinor' },
    ], data.items);
  }
  res.render('reports/sales', { title: 'Sales report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Sales' }], ...data, query: req.query });
}

async function salesByProduct(req, res) {
  const range = rangeFromQuery(req.query); const rows = await reportService.salesByProduct(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); const cols = [{label:'Product',key:'name'},{label:'SKU',key:'sku'},{label:'Qty',key:'qty'},{label:'Revenue',key:'revenue'},{label:'Discount',key:'discount'}]; if (req.user.role.permissions.includes('reports.cost_profit')) { cols.splice(4,0,{label:'COGS',key:'cogs'}); cols.push({label:'Gross profit',value:r=>r.revenue-r.cogs}); } return sendCsv(res, `sales-by-product-${range.startISO}-${range.endISO}.csv`, cols, rows); }
  res.render('reports/sales-by-product', { title: 'Product-wise sales', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Product-wise sales' }], rows, range, query: req.query, canCost: req.user.role.permissions.includes('reports.cost_profit') });
}

async function salesByBrand(req, res) {
  const range = rangeFromQuery(req.query); const rows = await reportService.salesByBrand(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); const cols=[{label:'Brand',key:'brand'},{label:'Qty',key:'qty'},{label:'Revenue',key:'revenue'}]; if(req.user.role.permissions.includes('reports.cost_profit')) cols.push({label:'COGS',key:'cogs'},{label:'Gross profit',value:r=>r.revenue-r.cogs}); return sendCsv(res, `sales-by-brand-${range.startISO}-${range.endISO}.csv`, cols, rows); }
  res.render('reports/sales-by-brand', { title: 'Brand-wise sales', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Brand-wise sales' }], rows, range, query: req.query, canCost: req.user.role.permissions.includes('reports.cost_profit') });
}

async function salesByStaff(req, res) {
  const range = rangeFromQuery(req.query); const rows = await reportService.salesByStaff(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `sales-by-staff-${range.startISO}-${range.endISO}.csv`, [{label:'Staff',key:'staff'},{label:'Invoices',key:'invoices'},{label:'Revenue',key:'revenue'},{label:'Paid',key:'paid'}], rows); }
  res.render('reports/sales-by-staff', { title: 'Sales staff performance', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Staff performance' }], rows, range, query: req.query });
}

async function salesByCustomer(req, res) {
  const range = rangeFromQuery(req.query); const rows = await reportService.salesByCustomer(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `sales-by-customer-${range.startISO}-${range.endISO}.csv`, [{label:'Customer',key:'name'},{label:'Invoices',key:'invoices'},{label:'Revenue',key:'revenue'},{label:'Outstanding',key:'outstanding'}], rows); }
  res.render('reports/sales-by-customer', { title: 'Customer-wise sales', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Customer-wise sales' }], rows, range, query: req.query });
}

async function salesReturns(req, res) {
  const data = await reportService.returnReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `sales-returns-${data.range.startISO}-${data.range.endISO}.csv`, [{label:'Return #',key:'returnNumber'},{label:'Date',value:r=>new Date(r.returnDate).toISOString()},{label:'Invoice',value:r=>r.sale?.invoiceNumber||''},{label:'Customer',value:r=>r.customer?.name||''},{label:'Refund',key:'totalRefundMinor'},{label:'Status',key:'status'}], data.items); }
  res.render('reports/sales-returns', { title: 'Sales return report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Sales returns' }], ...data, query: req.query });
}

async function paymentMethods(req, res) {
  const range = rangeFromQuery(req.query); const rows = await reportService.paymentMethodDistribution(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `payment-methods-${range.startISO}-${range.endISO}.csv`, [{label:'Method',key:'method'},{label:'Amount',key:'total'},{label:'Count',key:'count'}], rows); }
  res.render('reports/payment-methods', { title: 'Payment method report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Payment methods' }], rows, range, query: req.query });
}


async function inventory(req, res) {
  const data = await reportService.inventoryReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); const cols=[{label:'Name',key:'name'},{label:'SKU',key:'sku'},{label:'Stock',key:'stockQuantity'},{label:'Low threshold',key:'lowStockThreshold'}]; if(req.user.role.permissions.includes('reports.cost_profit')) cols.push({label:'Avg cost',value:r=>r.averageCostMinor},{label:'Valuation',value:r=>(r.stockQuantity||0)*(r.averageCostMinor||0)}); return sendCsv(res, 'inventory-report.csv', cols, data.items); }
  res.render('reports/inventory', { title: 'Inventory report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Inventory' }], ...data, query: req.query, canCost: req.user.role.permissions.includes('reports.cost_profit') });
}

async function stockMovements(req, res) {
  const data = await reportService.stockMovementReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `stock-movements-${data.range.startISO}-${data.range.endISO}.csv`, [{label:'Date',value:r=>new Date(r.createdAt).toISOString()},{label:'Product',value:r=>r.product?.name||''},{label:'SKU',value:r=>r.product?.sku||''},{label:'Type',key:'movementType'},{label:'Change',key:'quantityChange'},{label:'Resulting',key:'resultingQuantity'},{label:'User',value:r=>r.responsibleUser?.name||''},{label:'Reason',key:'reason'}], data.items); }
  res.render('reports/stock-movements', { title: 'Stock movement report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Stock movements' }], ...data, query: req.query });
}

async function serialized(req, res) {
  const data = await reportService.serializedInventoryReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, 'serialized-inventory.csv', [{label:'Product',value:r=>r.product?.name||''},{label:'SKU',value:r=>r.product?.sku||''},{label:'IMEI1',key:'imei1'},{label:'IMEI2',key:'imei2'},{label:'Serial',key:'serialNumber'},{label:'Status',key:'status'}], data.items); }
  res.render('reports/serialized', { title: 'Serialized inventory report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Serialized inventory' }], ...data, query: req.query });
}

async function imeiHistory(req, res) {
  const data = await reportService.imeiHistoryReport(req.query);
  res.render('reports/imei-history', { title: 'IMEI history report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'IMEI history' }], ...data, query: req.query });
}

async function purchases(req, res) {
  const data = await reportService.purchaseReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `purchases-${data.range.startISO}-${data.range.endISO}.csv`, [{label:'Purchase #',key:'purchaseNumber'},{label:'Date',value:r=>new Date(r.purchaseDate).toISOString()},{label:'Supplier',value:r=>r.supplier?.name||''},{label:'Total',key:'totalMinor'},{label:'Paid',key:'paidMinor'},{label:'Outstanding',key:'outstandingMinor'},{label:'Status',key:'status'}], data.items); }
  res.render('reports/purchases', { title: 'Purchase report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Purchases' }], ...data, query: req.query, suppliers: await Supplier.find().sort({name:1}).select('name').lean() });
}

async function supplierPayables(req, res) {
  const rows = await reportService.supplierPayableSummary();
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, 'supplier-payables.csv', [{label:'Supplier',key:'name'},{label:'Payable',key:'payable'},{label:'Active',key:'isActive'}], rows); }
  res.render('reports/supplier-payables', { title: 'Supplier payable summary', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Supplier payables' }], rows, query: req.query, canCost: req.user.role.permissions.includes('reports.cost_profit') });
}

async function receivables(req, res) {
  const data = await reportService.receivablesReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, 'receivables.csv', [{label:'Customer',key:'name'},{label:'Phone',key:'phone'},{label:'Receivable',key:'receivableBalanceMinor'}], data.items); }
  res.render('reports/receivables', { title: 'Receivables report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Receivables' }], ...data, query: req.query });
}

async function aging(req, res) {
  const data = await reportService.agingReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, 'receivables-aging.csv', [{label:'Invoice',key:'invoiceNumber'},{label:'Customer',value:r=>r.customer?.name||r.customerSnapshot?.name||''},{label:'Due date',value:r=>r.dueDate?new Date(r.dueDate).toISOString().slice(0,10):'No due date'},{label:'Outstanding',key:'outstandingMinor'}], data.rows); }
  res.render('reports/aging', { title: 'Receivables aging', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Aging' }], ...data, query: req.query });
}

async function collections(req, res) {
  const data = await reportService.collectionReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `collections-${data.range.startISO}-${data.range.endISO}.csv`, [{label:'Receipt',key:'receiptNumber'},{label:'Date',value:r=>new Date(r.paymentDate).toISOString()},{label:'Customer',value:r=>r.customer?.name||''},{label:'Method',key:'paymentMethod'},{label:'Amount',key:'amountMinor'},{label:'Status',key:'status'}], data.items); }
  res.render('reports/collections', { title: 'Payment collections', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Collections' }], ...data, query: req.query });
}

async function expenses(req, res) {
  const data = await reportService.expenseReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `expenses-${data.range.startISO}-${data.range.endISO}.csv`, [{label:'Expense #',key:'expenseNumber'},{label:'Date',value:r=>new Date(r.expenseDate).toISOString()},{label:'Category',key:'categoryName'},{label:'Method',key:'paymentMethod'},{label:'Amount',key:'amountMinor'},{label:'Status',key:'status'}], data.items); }
  res.render('reports/expenses', { title: 'Expense report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Expenses' }], ...data, query: req.query, categories: await ExpenseCategory.find().sort({name:1}).lean() });
}

async function financial(req, res) {
  const data = await reportService.financialReport(req.query);
  const canCost = req.user.role.permissions.includes('reports.cost_profit');
  res.render('reports/financial', { title: 'Financial report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Financial' }], ...data, query: req.query, canCost });
}

async function damaged(req, res) {
  const data = await reportService.damagedInventoryReport(req.query);
  res.render('reports/stock-movements', { title: 'Damaged inventory report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Damaged inventory' }], ...data, query: req.query, movementLabel: 'Damaged inventory' });
}
async function adjustments(req, res) {
  const data = await reportService.stockAdjustmentReport(req.query);
  res.render('reports/stock-movements', { title: 'Stock adjustment report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Stock adjustments' }], ...data, query: req.query, movementLabel: 'Stock adjustments' });
}
async function purchaseBySupplier(req, res) {
  const data = await reportService.purchaseBySupplier(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `purchases-by-supplier-${data.range.startISO}-${data.range.endISO}.csv`, [{label:'Supplier',key:'supplier'},{label:'Purchases',key:'count'},{label:'Total',key:'total'},{label:'Paid',key:'paid'},{label:'Outstanding',key:'outstanding'}], data.rows); }
  res.render('reports/purchases-by-supplier', { title: 'Supplier-wise purchases', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Supplier-wise purchases' }], ...data, query: req.query });
}
async function purchaseByProduct(req, res) {
  const data = await reportService.purchaseByProduct(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `purchases-by-product-${data.range.startISO}-${data.range.endISO}.csv`, [{label:'Product',key:'name'},{label:'SKU',key:'sku'},{label:'Qty',key:'qty'},{label:'Total',key:'total'}], data.rows); }
  res.render('reports/purchases-by-product', { title: 'Product-wise purchases', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Product-wise purchases' }], ...data, query: req.query });
}
async function purchaseCostHistory(req, res) {
  const data = await reportService.purchaseCostHistory(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `purchase-cost-history-${data.range.startISO}-${data.range.endISO}.csv`, [{label:'Date',value:r=>new Date(r.purchaseDate).toISOString()},{label:'Purchase',key:'purchaseNumber'},{label:'Supplier',value:r=>r.supplier?.name||''},{label:'Product',key:'name'},{label:'SKU',key:'sku'},{label:'Qty',key:'qty'},{label:'Unit cost',key:'unitCostMinor'}], data.rows); }
  res.render('reports/purchase-cost-history', { title: 'Purchase cost history', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Purchase cost history' }], ...data, query: req.query });
}
async function supplierPayments(req, res) {
  const data = await reportService.supplierPaymentSummaryReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `supplier-payments-${data.range.startISO}-${data.range.endISO}.csv`, [{label:'Supplier',key:'supplier'},{label:'Payments',key:'count'},{label:'Total',key:'total'}], data.rows); }
  res.render('reports/supplier-payments', { title: 'Recorded supplier payment summary', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Supplier payments' }], ...data, query: req.query });
}
async function overdueReceivables(req, res) {
  const data = await reportService.overdueReceivablesReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, 'overdue-receivables.csv', [{label:'Invoice',key:'invoiceNumber'},{label:'Customer',value:r=>r.customer?.name||r.customerSnapshot?.name||''},{label:'Due date',value:r=>r.dueDate?new Date(r.dueDate).toISOString().slice(0,10):''},{label:'Outstanding',key:'outstandingMinor'}], data.items); }
  res.render('reports/overdue-receivables', { title: 'Overdue receivables', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Overdue receivables' }], ...data, query: req.query });
}
async function creditSales(req, res) {
  const data = await reportService.creditSalesReport(req.query);
  if (req.query.export === 'csv') { if (!req.user.role.permissions.includes('reports.export')) return res.status(403).send('Forbidden'); return sendCsv(res, `credit-sales-${data.range.startISO}-${data.range.endISO}.csv`, [{label:'Invoice',key:'invoiceNumber'},{label:'Date',value:r=>new Date(r.saleDate).toISOString()},{label:'Customer',value:r=>r.customerSnapshot?.name||''},{label:'Total',key:'totalMinor'},{label:'Outstanding',key:'outstandingMinor'},{label:'Due date',value:r=>r.dueDate?new Date(r.dueDate).toISOString().slice(0,10):''}], data.items); }
  res.render('reports/credit-sales', { title: 'Credit sales report', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Credit sales' }], ...data, query: req.query });
}
async function customerLedger(req, res) {
  const data = await reportService.customerLedgerReport(req.params.customerId, req.query);
  if (!data) return res.status(404).render('errors/error', { title: 'Not found', code: 404, message: 'Customer not found', requestId: req.id });
  res.render('reports/customer-ledger', { title: 'Customer ledger', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Customer ledger' }], ...data, query: req.query });
}
async function customerHistory(req, res) {
  const data = await reportService.customerTransactionHistory(req.params.customerId, req.query);
  if (!data) return res.status(404).render('errors/error', { title: 'Not found', code: 404, message: 'Customer not found', requestId: req.id });
  res.render('reports/customer-history', { title: 'Customer transaction history', breadcrumbs: [{ label: 'Reports', url: '/reports' }, { label: 'Customer history' }], ...data, query: req.query });
}
async function globalSearch(req, res) {
  const q = String(req.query.q || '').trim();
  const results = await reportService.globalSearch(q, req.user);
  res.render('reports/search', { title: 'Search', breadcrumbs: [{ label: 'Search' }], q, results });
}

module.exports = { index, sales, salesByProduct, salesByBrand, salesByStaff, salesByCustomer, salesReturns, paymentMethods, inventory, stockMovements, serialized, imeiHistory, damaged, adjustments, purchases, purchaseBySupplier, purchaseByProduct, purchaseCostHistory, supplierPayables, supplierPayments, receivables, aging, overdueReceivables, collections, creditSales, customerLedger, customerHistory, expenses, financial, globalSearch };
