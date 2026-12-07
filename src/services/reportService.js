const mongoose = require('mongoose');
const Sale = require('../models/Sale');
const CustomerPayment = require('../models/CustomerPayment');
const Expense = require('../models/Expense');
const ReturnCase = require('../models/ReturnCase');
const Product = require('../models/Product');
const Purchase = require('../models/Purchase');
const Supplier = require('../models/Supplier');
const SupplierTransaction = require('../models/SupplierTransaction');
const Customer = require('../models/Customer');
const StockMovement = require('../models/StockMovement');
const SerializedUnit = require('../models/SerializedUnit');
const WarrantyCase = require('../models/WarrantyCase');
const { rangeFromQuery, matchDate, ZONE } = require('../utils/dateRange');
const { pagination, pageResult } = require('../utils/pagination');

const SALE_OPEN = ['confirmed', 'partially_returned', 'returned'];
const ESC = (s='') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const str = (v) => (Array.isArray(v) ? v[0] : v) == null ? '' : String(v);
const oid = (v) => { const s = str(v); return mongoose.Types.ObjectId.isValid(s) ? new mongoose.Types.ObjectId(s) : null; };
function saleMatch(range, extra = {}) { return { status: { $in: SALE_OPEN }, ...matchDate('saleDate', range), ...extra }; }
function postedPaymentMatch(range, extra = {}) { return { status: 'posted', ...matchDate('paymentDate', range), ...extra }; }
function postedExpenseMatch(range, extra = {}) { return { status: 'posted', ...matchDate('expenseDate', range), ...extra }; }
function completedReturnMatch(range, extra = {}) { return { status: { $in: ['approved', 'completed'] }, ...matchDate('returnDate', range), ...extra }; }
async function sum(model, match, field) {
  const r = await model.aggregate([{ $match: match }, { $group: { _id: null, total: { $sum: `$${field}` } } }]);
  return r[0]?.total || 0;
}
function dayExpr(field) { return { $dateToString: { format: '%Y-%m-%d', date: `$${field}`, timezone: ZONE } }; }
async function returnImpact(range) {
  const r = await ReturnCase.aggregate([
    { $match: completedReturnMatch(range) },
    { $project: { returnDate: 1, totalRefundMinor: 1, restockedCogs: { $sum: { $map: { input: { $filter: { input: '$lines', as: 'l', cond: '$$l.restock' } }, as: 'l', in: { $multiply: ['$$l.unitCostMinor', '$$l.quantity'] } } } } } },
    { $group: { _id: null, refund: { $sum: '$totalRefundMinor' }, restockedCogs: { $sum: '$restockedCogs' } } }
  ]);
  return r[0] || { refund: 0, restockedCogs: 0 };
}
async function dailyReturnImpact(range) {
  const rows = await ReturnCase.aggregate([
    { $match: completedReturnMatch(range) },
    { $project: { day: dayExpr('returnDate'), totalRefundMinor: 1, restockedCogs: { $sum: { $map: { input: { $filter: { input: '$lines', as: 'l', cond: '$$l.restock' } }, as: 'l', in: { $multiply: ['$$l.unitCostMinor', '$$l.quantity'] } } } } } },
    { $group: { _id: '$day', refund: { $sum: '$totalRefundMinor' }, restockedCogs: { $sum: '$restockedCogs' } } }
  ]);
  const map = new Map();
  rows.forEach(r => map.set(r._id, r));
  return map;
}

async function dashboardSummary(query) {
  const range = rangeFromQuery(query);
  const today = rangeFromQuery({ range: 'today' });
  const [todaySales, periodSales, periodDiscount, collections, customerDues, totalPurchases, supplierPayables, grossProfitBase, expenses, inventoryValuation, lowStock, outOfStock, unitsSold, recentSales, recentPayments, openWarranty, retImpact] = await Promise.all([
    sum(Sale, saleMatch(today), 'totalMinor'),
    sum(Sale, saleMatch(range), 'totalMinor'),
    Sale.aggregate([{ $match: saleMatch(range) }, { $group: { _id: null, total: { $sum: { $add: ['$discountMinor', { $sum: '$lines.discountMinor' }] } } } }]).then(r => r[0]?.total || 0),
    sum(CustomerPayment, postedPaymentMatch(range), 'amountMinor'),
    Customer.aggregate([{ $match: { isWalkIn: { $ne: true } } }, { $group: { _id: null, total: { $sum: '$receivableBalanceMinor' } } }]).then(r => r[0]?.total || 0),
    sum(Purchase, { status: 'confirmed', ...matchDate('purchaseDate', range) }, 'totalMinor'),
    Supplier.aggregate([{ $group: { _id: null, total: { $sum: '$payableBalanceMinor' } } }]).then(r => r[0]?.total || 0),
    Sale.aggregate([{ $match: saleMatch(range) }, { $group: { _id: null, revenue: { $sum: '$totalMinor' }, cogs: { $sum: '$costOfGoodsSoldMinor' } } }]).then(r => r[0] || { revenue: 0, cogs: 0 }),
    sum(Expense, postedExpenseMatch(range), 'amountMinor'),
    Product.aggregate([{ $match: { isActive: true } }, { $group: { _id: null, total: { $sum: { $multiply: ['$stockQuantity', { $ifNull: ['$averageCostMinor', 0] }] } } } }]).then(r => r[0]?.total || 0),
    Product.countDocuments({ isActive: true, $expr: { $and: [{ $gt: ['$stockQuantity', 0] }, { $lte: ['$stockQuantity', '$lowStockThreshold'] }] } }),
    Product.countDocuments({ isActive: true, stockQuantity: 0 }),
    Sale.aggregate([{ $match: saleMatch(range) }, { $unwind: '$lines' }, { $group: { _id: null, total: { $sum: '$lines.quantity' } } }]).then(r => r[0]?.total || 0),
    Sale.find({ status: { $in: SALE_OPEN } }).sort({ saleDate: -1 }).limit(8).select('invoiceNumber saleDate totalMinor paymentStatus customerSnapshot status').lean(),
    CustomerPayment.find({ status: 'posted' }).populate('customer', 'name').sort({ paymentDate: -1 }).limit(8).select('receiptNumber paymentDate amountMinor paymentMethod customer').lean(),
    WarrantyCase.countDocuments({ status: { $in: ['open', 'under_review', 'sent_for_repair'] } }),
    returnImpact(range),
  ]);
  const returnRefunds = retImpact.refund || 0;
  const restockedCogs = retImpact.restockedCogs || 0;
  const netSales = Math.max(0, periodSales - returnRefunds);
  const adjustedCogs = Math.max(0, (grossProfitBase.cogs || 0) - restockedCogs);
  const grossProfit = netSales - adjustedCogs;
  const operatingProfit = grossProfit - expenses;
  return {
    range,
    kpis: { todaySales, periodSales, netSales, collections, customerDues, totalPurchases, supplierPayables, grossProfit, expenses, operatingProfit, inventoryValuation, lowStock, outOfStock, unitsSold, periodDiscount, returnRefunds },
    recentSales, recentPayments, openWarranty
  };
}

async function salesTrend(query) {
  const range = rangeFromQuery(query);
  const [rows, retMap] = await Promise.all([
    Sale.aggregate([{ $match: saleMatch(range) }, { $group: { _id: dayExpr('saleDate'), sales: { $sum: '$totalMinor' }, cogs: { $sum: '$costOfGoodsSoldMinor' } } }, { $sort: { _id: 1 } }]),
    dailyReturnImpact(range)
  ]);
  const map = new Map();
  rows.forEach(r => {
    const ret = retMap.get(r._id) || { refund: 0, restockedCogs: 0 };
    const netSales = Math.max(0, r.sales - ret.refund);
    const adjustedCogs = Math.max(0, r.cogs - ret.restockedCogs);
    map.set(r._id, { date: r._id, sales: r.sales, netSales, grossProfit: netSales - adjustedCogs });
  });
  for (const [day, ret] of retMap.entries()) {
    if (!map.has(day)) map.set(day, { date: day, sales: 0, netSales: 0, grossProfit: -ret.refund + ret.restockedCogs });
  }
  return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
}

async function expenseTrend(query) {
  const range = rangeFromQuery(query);
  const rows = await Expense.aggregate([
    { $match: postedExpenseMatch(range) },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$expenseDate', timezone: 'Asia/Karachi' } }, total: { $sum: '$amountMinor' } } },
    { $sort: { _id: 1 } }
  ]);
  return rows.map(r => ({ date: r._id, expenses: r.total }));
}

async function salesVsCollections(query) {
  const range = rangeFromQuery(query);
  const [sales, collections] = await Promise.all([
    Sale.aggregate([{ $match: saleMatch(range) }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$saleDate', timezone: 'Asia/Karachi' } }, total: { $sum: '$totalMinor' } } }, { $sort: { _id: 1 } }]),
    CustomerPayment.aggregate([{ $match: postedPaymentMatch(range) }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paymentDate', timezone: 'Asia/Karachi' } }, total: { $sum: '$amountMinor' } } }, { $sort: { _id: 1 } }])
  ]);
  const map = new Map();
  sales.forEach(r => map.set(r._id, { date: r._id, sales: r.total, collections: 0 }));
  collections.forEach(r => { const v = map.get(r._id) || { date: r._id, sales: 0, collections: 0 }; v.collections = r.total; map.set(r._id, v); });
  return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
}

async function salesByCategory(query) {
  const range = rangeFromQuery(query);
  return Sale.aggregate([
    { $match: saleMatch(range) }, { $unwind: '$lines' },
    { $lookup: { from: 'products', localField: 'lines.product', foreignField: '_id', as: 'product' } }, { $unwind: '$product' },
    { $lookup: { from: 'masterdatas', localField: 'product.category', foreignField: '_id', as: 'category' } }, { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
    { $group: { _id: '$category.name', total: { $sum: '$lines.lineTotalMinor' }, qty: { $sum: '$lines.quantity' } } },
    { $sort: { total: -1 } }
  ]).then(rows => rows.map(r => ({ category: r._id || 'Uncategorized', total: r.total, qty: r.qty })));
}

async function topSellingProducts(query) {
  const range = rangeFromQuery(query);
  return Sale.aggregate([
    { $match: saleMatch(range) }, { $unwind: '$lines' },
    { $group: { _id: '$lines.product', name: { $first: '$lines.productName' }, sku: { $first: '$lines.sku' }, qty: { $sum: '$lines.quantity' }, revenue: { $sum: '$lines.lineTotalMinor' }, cogs: { $sum: '$lines.lineCostMinor' } } },
    { $sort: { revenue: -1 } }, { $limit: 10 }
  ]).then(rows => rows.map(r => ({ ...r, grossProfit: r.revenue - r.cogs })));
}

async function paymentMethodDistribution(query) {
  const range = rangeFromQuery(query);
  return CustomerPayment.aggregate([
    { $match: postedPaymentMatch(range) },
    { $group: { _id: '$paymentMethod', total: { $sum: '$amountMinor' }, count: { $sum: 1 } } },
    { $sort: { total: -1 } }
  ]).then(rows => rows.map(r => ({ method: r._id || 'Unknown', total: r.total, count: r.count })));
}

async function outstandingReceivablesAging() {
  const now = Date.now();
  const buckets = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, over90: 0, noDueDate: 0 };
  const sales = await Sale.find({ status: { $in: ['confirmed', 'partially_returned'] }, outstandingMinor: { $gt: 0 } }).select('outstandingMinor dueDate saleDate');
  for (const s of sales) {
    const amt = s.outstandingMinor;
    if (!s.dueDate) { buckets.noDueDate += amt; continue; }
    const days = Math.floor((now - new Date(s.dueDate).getTime()) / 86400000);
    if (days <= 0) buckets.current += amt;
    else if (days <= 30) buckets.d1_30 += amt;
    else if (days <= 60) buckets.d31_60 += amt;
    else if (days <= 90) buckets.d61_90 += amt;
    else buckets.over90 += amt;
  }
  return buckets;
}

async function stockDistribution() {
  const rows = await Product.aggregate([
    { $match: { isActive: true } },
    { $lookup: { from: 'masterdatas', localField: 'category', foreignField: '_id', as: 'category' } }, { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
    { $group: { _id: '$category.name', qty: { $sum: '$stockQuantity' }, value: { $sum: { $multiply: ['$stockQuantity', { $ifNull: ['$averageCostMinor', 0] }] } } } },
    { $sort: { value: -1 } }
  ]);
  return rows.map(r => ({ category: r._id || 'Uncategorized', qty: r.qty, value: r.value }));
}


function csvSafeFilename(name) { return name.replace(/[^a-z0-9-_]+/gi, '_'); }

async function salesReport(query) {
  const range = rangeFromQuery(query);
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = saleMatch(range);
  if (str(query.status)) filter.status = str(query.status);
  if (str(query.paymentStatus)) filter.paymentStatus = str(query.paymentStatus);
  if (str(query.q)) { const q = ESC(str(query.q)); filter.$or = [{ invoiceNumber: { $regex: q, $options: 'i' } }, { 'customerSnapshot.name': { $regex: q, $options: 'i' } }]; }
  const [items, total, totals] = await Promise.all([
    Sale.find(filter).sort({ saleDate: -1 }).skip(skip).limit(limit).select('invoiceNumber saleDate customerSnapshot status paymentStatus totalMinor paidMinor outstandingMinor costOfGoodsSoldMinor discountMinor'),
    Sale.countDocuments(filter),
    Sale.aggregate([{ $match: filter }, { $group: { _id: null, sales: { $sum: '$totalMinor' }, paid: { $sum: '$paidMinor' }, outstanding: { $sum: '$outstandingMinor' }, cogs: { $sum: '$costOfGoodsSoldMinor' } } }])
  ]);
  return { ...pageResult(items, total, page, limit), range, totals: totals[0] || { sales: 0, paid: 0, outstanding: 0, cogs: 0 } };
}

async function salesByProduct(query) {
  const range = rangeFromQuery(query);
  return Sale.aggregate([
    { $match: saleMatch(range) }, { $unwind: '$lines' },
    { $group: { _id: '$lines.product', name: { $first: '$lines.productName' }, sku: { $first: '$lines.sku' }, qty: { $sum: '$lines.quantity' }, revenue: { $sum: '$lines.lineTotalMinor' }, cogs: { $sum: '$lines.lineCostMinor' }, discount: { $sum: '$lines.discountMinor' } } },
    { $sort: { revenue: -1 } }, { $limit: 200 }
  ]);
}

async function salesByBrand(query) {
  const range = rangeFromQuery(query);
  return Sale.aggregate([
    { $match: saleMatch(range) }, { $unwind: '$lines' },
    { $lookup: { from: 'products', localField: 'lines.product', foreignField: '_id', as: 'product' } }, { $unwind: '$product' },
    { $lookup: { from: 'masterdatas', localField: 'product.brand', foreignField: '_id', as: 'brand' } }, { $unwind: { path: '$brand', preserveNullAndEmptyArrays: true } },
    { $group: { _id: '$brand.name', qty: { $sum: '$lines.quantity' }, revenue: { $sum: '$lines.lineTotalMinor' }, cogs: { $sum: '$lines.lineCostMinor' } } },
    { $sort: { revenue: -1 } }
  ]).then(rows => rows.map(r => ({ brand: r._id || 'Unbranded', ...r })));
}

async function salesByStaff(query) {
  const range = rangeFromQuery(query);
  return Sale.aggregate([
    { $match: saleMatch(range) },
    { $group: { _id: '$createdBy', invoices: { $sum: 1 }, revenue: { $sum: '$totalMinor' }, paid: { $sum: '$paidMinor' } } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } }, { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
    { $sort: { revenue: -1 } }
  ]).then(rows => rows.map(r => ({ staff: r.user?.name || 'Unknown', invoices: r.invoices, revenue: r.revenue, paid: r.paid })));
}

async function salesByCustomer(query) {
  const range = rangeFromQuery(query);
  return Sale.aggregate([
    { $match: saleMatch(range) },
    { $group: { _id: '$customer', name: { $first: '$customerSnapshot.name' }, invoices: { $sum: 1 }, revenue: { $sum: '$totalMinor' }, outstanding: { $sum: '$outstandingMinor' } } },
    { $sort: { revenue: -1 } }, { $limit: 200 }
  ]);
}

async function returnReport(query) {
  const range = rangeFromQuery(query);
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = completedReturnMatch(range);
  const [items, total, totals] = await Promise.all([
    ReturnCase.find(filter).populate('sale', 'invoiceNumber').populate('customer', 'name').sort({ returnDate: -1 }).skip(skip).limit(limit),
    ReturnCase.countDocuments(filter),
    ReturnCase.aggregate([{ $match: filter }, { $group: { _id: null, refund: { $sum: '$totalRefundMinor' }, count: { $sum: 1 } } }])
  ]);
  return { ...pageResult(items, total, page, limit), range, totals: totals[0] || { refund: 0, count: 0 } };
}

async function inventoryReport(query) {
  const { page, limit, skip } = pagination(query, { limit: 50 });
  const filter = {};
  if (str(query.q)) { const q = ESC(str(query.q)); filter.$or = [{ name: { $regex: q, $options: 'i' } }, { sku: { $regex: q, $options: 'i' } }]; }
  if (str(query.stock) === 'low') filter.$expr = { $and: [{ $gt: ['$stockQuantity', 0] }, { $lte: ['$stockQuantity', '$lowStockThreshold'] }] };
  if (str(query.stock) === 'out') filter.stockQuantity = 0;
  const [items, total, summary] = await Promise.all([
    Product.find(filter).select('+averageCostMinor +purchaseCostMinor').populate('category brand', 'name').sort({ name: 1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
    Product.aggregate([{ $match: filter }, { $group: { _id: null, qty: { $sum: '$stockQuantity' }, value: { $sum: { $multiply: ['$stockQuantity', { $ifNull: ['$averageCostMinor', 0] }] } } } }])
  ]);
  return { ...pageResult(items, total, page, limit), summary: summary[0] || { qty: 0, value: 0 } };
}

async function stockMovementReport(query) {
  const range = rangeFromQuery(query);
  const { page, limit, skip } = pagination(query, { limit: 50 });
  const filter = matchDate('createdAt', range);
  if (oid(query.product)) filter.product = oid(query.product);
  if (str(query.type)) filter.movementType = str(query.type);
  const [items, total] = await Promise.all([
    StockMovement.find(filter).populate('product', 'name sku').populate('responsibleUser', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit),
    StockMovement.countDocuments(filter)
  ]);
  return { ...pageResult(items, total, page, limit), range };
}

async function purchaseReport(query) {
  const range = rangeFromQuery(query);
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = { status: 'confirmed', ...matchDate('purchaseDate', range) };
  if (oid(query.supplier)) filter.supplier = oid(query.supplier);
  const [items, total, totals] = await Promise.all([
    Purchase.find(filter).populate('supplier', 'name').sort({ purchaseDate: -1 }).skip(skip).limit(limit),
    Purchase.countDocuments(filter),
    Purchase.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$totalMinor' }, paid: { $sum: '$paidMinor' }, outstanding: { $sum: '$outstandingMinor' } } }])
  ]);
  return { ...pageResult(items, total, page, limit), range, totals: totals[0] || { total: 0, paid: 0, outstanding: 0 } };
}

async function supplierPayableSummary() {
  return Supplier.find({}).select('+payableBalanceMinor').sort({ name: 1 }).lean().then(rows => rows.map(r => ({ name: r.name, payable: r.payableBalanceMinor || 0, isActive: r.isActive })));
}

async function receivablesReport(query) {
  const { page, limit, skip } = pagination(query, { limit: 50 });
  const filter = { isWalkIn: { $ne: true }, receivableBalanceMinor: { $gt: 0 } };
  if (str(query.q)) { const q = ESC(str(query.q)); filter.$or = [{ name: { $regex: q, $options: 'i' } }, { phone: { $regex: q, $options: 'i' } }]; }
  const [items, total, totals] = await Promise.all([
    Customer.find(filter).select('+receivableBalanceMinor').sort({ receivableBalanceMinor: -1 }).skip(skip).limit(limit),
    Customer.countDocuments(filter),
    Customer.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$receivableBalanceMinor' } } }])
  ]);
  return { ...pageResult(items, total, page, limit), totals: totals[0] || { total: 0 } };
}

async function agingReport() {
  const buckets = await outstandingReceivablesAging();
  const rows = await Sale.find({ status: { $in: ['confirmed', 'partially_returned'] }, outstandingMinor: { $gt: 0 } })
    .populate('customer', 'name phone').sort({ dueDate: 1, saleDate: 1 }).select('invoiceNumber customer customerSnapshot outstandingMinor dueDate saleDate');
  return { buckets, rows };
}

async function collectionReport(query) {
  const range = rangeFromQuery(query);
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = postedPaymentMatch(range);
  if (str(query.method)) filter.paymentMethod = str(query.method);
  const [items, total, totals] = await Promise.all([
    CustomerPayment.find(filter).populate('customer', 'name').sort({ paymentDate: -1 }).skip(skip).limit(limit),
    CustomerPayment.countDocuments(filter),
    CustomerPayment.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$amountMinor' } } }])
  ]);
  return { ...pageResult(items, total, page, limit), range, totals: totals[0] || { total: 0 } };
}

async function expenseReport(query) {
  const range = rangeFromQuery(query);
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = postedExpenseMatch(range);
  if (oid(query.category)) filter.category = oid(query.category);
  const [items, total, totals, byCategory] = await Promise.all([
    Expense.find(filter).populate('category', 'name').sort({ expenseDate: -1 }).skip(skip).limit(limit),
    Expense.countDocuments(filter),
    Expense.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$amountMinor' } } }]),
    Expense.aggregate([{ $match: filter }, { $group: { _id: '$categoryName', total: { $sum: '$amountMinor' } } }, { $sort: { total: -1 } }])
  ]);
  return { ...pageResult(items, total, page, limit), range, totals: totals[0] || { total: 0 }, byCategory };
}

async function financialReport(query) {
  const range = rangeFromQuery(query);
  const [sales, discounts, returns, cogs, restockedCogs, expenses, collections, supplierPayments, receivables, refundTotal] = await Promise.all([
    sum(Sale, saleMatch(range), 'totalMinor'),
    Sale.aggregate([{ $match: saleMatch(range) }, { $group: { _id: null, total: { $sum: { $add: ['$discountMinor', { $sum: '$lines.discountMinor' }] } } } }]).then(r => r[0]?.total || 0),
    sum(ReturnCase, completedReturnMatch(range), 'totalRefundMinor'),
    Sale.aggregate([{ $match: saleMatch(range) }, { $group: { _id: null, total: { $sum: '$costOfGoodsSoldMinor' } } }]).then(r => r[0]?.total || 0),
    ReturnCase.aggregate([{ $match: completedReturnMatch(range) }, { $unwind: '$lines' }, { $match: { 'lines.restock': true } }, { $group: { _id: null, total: { $sum: { $multiply: ['$lines.unitCostMinor', '$lines.quantity'] } } } }]).then(r => r[0]?.total || 0),
    sum(Expense, postedExpenseMatch(range), 'amountMinor'),
    sum(CustomerPayment, postedPaymentMatch(range), 'amountMinor'),
    sum(SupplierTransaction, { type: 'payment', ...matchDate('createdAt', range) }, 'creditMinor'),
    Customer.aggregate([{ $match: { isWalkIn: { $ne: true } } }, { $group: { _id: null, total: { $sum: '$receivableBalanceMinor' } } }]).then(r => r[0]?.total || 0),
    sum(ReturnCase, completedReturnMatch(range), 'totalRefundMinor'),
  ]);
  const netSales = Math.max(0, sales - returns);
  const adjustedCogs = Math.max(0, cogs - restockedCogs);
  const grossProfit = netSales - adjustedCogs;
  const operatingProfit = grossProfit - expenses;
  return { range, sales, discounts, returns, netSales, cogs, restockedCogs, adjustedCogs, grossProfit, expenses, operatingProfit, collections, supplierPayments, receivables, refundTotal };
}

async function globalSearch(q, user) {
  const term = String(q || '').trim();
  if (!term) return { customers: [], products: [], invoices: [], suppliers: [], purchases: [], serialized: [] };
  const rx = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const perms = user?.role?.permissions || [];
  const can = (p) => perms.includes(p);
  const [customers, products, invoices, suppliers, purchases, serialized] = await Promise.all([
    can('customers.view') ? Customer.find({ isWalkIn: { $ne: true }, $or: [{ name: rx }, { phone: rx }] }).limit(8).select('name phone receivableBalanceMinor') : [],
    can('inventory.view') ? Product.find({ $or: [{ name: rx }, { sku: rx }] }).limit(8).select('name sku stockQuantity sellingPriceMinor') : [],
    can('sales.view') ? Sale.find({ $or: [{ invoiceNumber: rx }, { 'customerSnapshot.name': rx }, { 'customerSnapshot.phone': rx }] }).limit(8).select('invoiceNumber saleDate totalMinor status customerSnapshot') : [],
    can('suppliers.view') ? Supplier.find({ $or: [{ name: rx }, { phone: rx }] }).limit(8).select('name phone payableBalanceMinor') : [],
    can('purchases.view') ? Purchase.find({ $or: [{ purchaseNumber: rx }, { supplierInvoiceReference: rx }] }).limit(8).populate('supplier', 'name').select('purchaseNumber purchaseDate totalMinor status supplier') : [],
    can('inventory.view') ? SerializedUnit.find({ $or: [{ imei1: rx }, { imei2: rx }, { serialNumber: rx }] }).limit(8).populate('product', 'name sku').select('imei1 imei2 serialNumber status product') : [],
  ]);
  return { customers, products, invoices, suppliers, purchases, serialized };
}


async function serializedInventoryReport(query) {
  const { page, limit, skip } = pagination(query, { limit: 50 });
  const filter = {};
  if (str(query.status)) filter.status = str(query.status);
  if (str(query.q)) { const q = ESC(str(query.q)); filter.$or = [{ imei1: { $regex: q, $options: 'i' } }, { imei2: { $regex: q, $options: 'i' } }, { serialNumber: { $regex: q, $options: 'i' } }]; }
  const [items, total] = await Promise.all([
    SerializedUnit.find(filter).populate('product', 'name sku').populate('supplier', 'name').sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    SerializedUnit.countDocuments(filter)
  ]);
  return { ...pageResult(items, total, page, limit) };
}

async function imeiHistoryReport(query) {
  const q = String(query.q || '').trim();
  if (!q) return { items: [], q: '' };
  const rx = new RegExp(ESC(q), 'i');
  const units = await SerializedUnit.find({ $or: [{ imei1: rx }, { imei2: rx }, { serialNumber: rx }] }).populate('product', 'name sku').limit(25).lean();
  return { items: units, q };
}

async function damagedInventoryReport(query) {
  const { page, limit, skip } = pagination(query, { limit: 50 });
  const filter = { movementType: 'damaged', ...matchDate('createdAt', rangeFromQuery(query)) };
  const [items, total] = await Promise.all([
    StockMovement.find(filter).populate('product', 'name sku').populate('responsibleUser', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    StockMovement.countDocuments(filter)
  ]);
  return { ...pageResult(items, total, page, limit), range: rangeFromQuery(query) };
}

async function stockAdjustmentReport(query) {
  const { page, limit, skip } = pagination(query, { limit: 50 });
  const filter = { movementType: { $in: ['adjustment_in', 'adjustment_out'] }, ...matchDate('createdAt', rangeFromQuery(query)) };
  const [items, total] = await Promise.all([
    StockMovement.find(filter).populate('product', 'name sku').populate('responsibleUser', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    StockMovement.countDocuments(filter)
  ]);
  return { ...pageResult(items, total, page, limit), range: rangeFromQuery(query) };
}

async function purchaseBySupplier(query) {
  const range = rangeFromQuery(query);
  const rows = await Purchase.aggregate([
    { $match: { status: 'confirmed', ...matchDate('purchaseDate', range) } },
    { $group: { _id: '$supplier', total: { $sum: '$totalMinor' }, paid: { $sum: '$paidMinor' }, outstanding: { $sum: '$outstandingMinor' }, count: { $sum: 1 } } },
    { $lookup: { from: 'suppliers', localField: '_id', foreignField: '_id', as: 'supplier' } }, { $unwind: { path: '$supplier', preserveNullAndEmptyArrays: true } },
    { $sort: { total: -1 } }
  ]);
  return { range, rows: rows.map(r => ({ supplier: r.supplier?.name || 'Unknown', total: r.total, paid: r.paid, outstanding: r.outstanding, count: r.count })) };
}

async function purchaseByProduct(query) {
  const range = rangeFromQuery(query);
  const rows = await Purchase.aggregate([
    { $match: { status: 'confirmed', ...matchDate('purchaseDate', range) } }, { $unwind: '$lines' },
    { $group: { _id: '$lines.product', name: { $first: '$lines.productName' }, sku: { $first: '$lines.sku' }, qty: { $sum: '$lines.quantity' }, total: { $sum: '$lines.lineTotalMinor' } } },
    { $sort: { total: -1 } }, { $limit: 200 }
  ]);
  return { range, rows };
}

async function purchaseCostHistory(query) {
  const range = rangeFromQuery(query);
  const filter = { status: 'confirmed', ...matchDate('purchaseDate', range) };
  if (str(query.q)) { const q = ESC(str(query.q)); filter['lines.sku'] = { $regex: q, $options: 'i' }; }
  const rows = await Purchase.aggregate([
    { $match: filter }, { $unwind: '$lines' },
    ...(str(query.q) ? [{ $match: { 'lines.sku': { $regex: ESC(str(query.q)), $options: 'i' } } }] : []),
    { $sort: { purchaseDate: -1 } }, { $limit: 200 },
    { $project: { purchaseDate: 1, purchaseNumber: 1, supplier: 1, name: '$lines.productName', sku: '$lines.sku', qty: '$lines.quantity', unitCostMinor: '$lines.unitCostMinor', lineTotalMinor: '$lines.lineTotalMinor' } },
    { $lookup: { from: 'suppliers', localField: 'supplier', foreignField: '_id', as: 'supplier' } }, { $unwind: { path: '$supplier', preserveNullAndEmptyArrays: true } }
  ]);
  return { range, rows };
}

async function supplierPaymentSummaryReport(query) {
  const range = rangeFromQuery(query);
  const rows = await SupplierTransaction.aggregate([
    { $match: { type: 'payment', ...matchDate('createdAt', range) } },
    { $group: { _id: '$supplier', total: { $sum: '$creditMinor' }, count: { $sum: 1 } } },
    { $lookup: { from: 'suppliers', localField: '_id', foreignField: '_id', as: 'supplier' } }, { $unwind: { path: '$supplier', preserveNullAndEmptyArrays: true } },
    { $sort: { total: -1 } }
  ]);
  return { range, rows: rows.map(r => ({ supplier: r.supplier?.name || 'Unknown', total: r.total, count: r.count })) };
}

async function overdueReceivablesReport(query) {
  const now = new Date();
  const { page, limit, skip } = pagination(query, { limit: 50 });
  const filter = { status: { $in: ['confirmed', 'partially_returned'] }, outstandingMinor: { $gt: 0 }, dueDate: { $lt: now } };
  const [items, total, totals] = await Promise.all([
    Sale.find(filter).populate('customer', 'name phone').sort({ dueDate: 1 }).skip(skip).limit(limit).select('invoiceNumber saleDate dueDate outstandingMinor totalMinor customer customerSnapshot').lean(),
    Sale.countDocuments(filter),
    Sale.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$outstandingMinor' } } }])
  ]);
  return { ...pageResult(items, total, page, limit), totals: totals[0] || { total: 0 } };
}

async function creditSalesReport(query) {
  const range = rangeFromQuery(query);
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = saleMatch(range, { saleType: 'credit' });
  const [items, total, totals] = await Promise.all([
    Sale.find(filter).sort({ saleDate: -1 }).skip(skip).limit(limit).select('invoiceNumber saleDate customerSnapshot totalMinor paidMinor outstandingMinor dueDate status').lean(),
    Sale.countDocuments(filter),
    Sale.aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: '$totalMinor' }, outstanding: { $sum: '$outstandingMinor' } } }])
  ]);
  return { ...pageResult(items, total, page, limit), range, totals: totals[0] || { total: 0, outstanding: 0 } };
}

async function customerLedgerReport(customerId, query) {
  const range = rangeFromQuery(query);
  const customer = await Customer.findById(customerId).lean();
  if (!customer) return null;
  const [sales, payments, returns] = await Promise.all([
    Sale.find({ customer: customerId, status: { $in: SALE_OPEN }, ...matchDate('saleDate', range) }).sort({ saleDate: 1 }).select('invoiceNumber saleDate totalMinor paidMinor outstandingMinor status').lean(),
    CustomerPayment.find({ customer: customerId, status: 'posted', ...matchDate('paymentDate', range) }).sort({ paymentDate: 1 }).select('receiptNumber paymentDate amountMinor paymentMethod allocations').lean(),
    ReturnCase.find({ customer: customerId, status: { $in: ['approved', 'completed'] }, ...matchDate('returnDate', range) }).sort({ returnDate: 1 }).select('returnNumber returnDate totalRefundMinor sale').lean()
  ]);
  return { customer, range, sales, payments, returns };
}

async function customerTransactionHistory(customerId, query) {
  const range = rangeFromQuery(query);
  const customer = await Customer.findById(customerId).lean();
  if (!customer) return null;
  const [sales, payments, returns] = await Promise.all([
    Sale.find({ customer: customerId, ...matchDate('saleDate', range) }).sort({ saleDate: -1 }).select('invoiceNumber saleDate totalMinor paidMinor outstandingMinor status paymentStatus').lean(),
    CustomerPayment.find({ customer: customerId, ...matchDate('paymentDate', range) }).sort({ paymentDate: -1 }).select('receiptNumber paymentDate amountMinor paymentMethod status').lean(),
    ReturnCase.find({ customer: customerId, ...matchDate('returnDate', range) }).sort({ returnDate: -1 }).select('returnNumber returnDate totalRefundMinor status').lean()
  ]);
  return { customer, range, sales, payments, returns };
}

module.exports = {
  dashboardSummary, salesTrend, expenseTrend, salesVsCollections, salesByCategory, topSellingProducts, paymentMethodDistribution, outstandingReceivablesAging, stockDistribution,
  salesReport, salesByProduct, salesByBrand, salesByStaff, salesByCustomer, returnReport,
  inventoryReport, stockMovementReport, serializedInventoryReport, imeiHistoryReport, damagedInventoryReport, stockAdjustmentReport,
  purchaseReport, purchaseBySupplier, purchaseByProduct, purchaseCostHistory, supplierPayableSummary, supplierPaymentSummaryReport,
  receivablesReport, agingReport, overdueReceivablesReport, collectionReport, creditSalesReport, customerLedgerReport, customerTransactionHistory,
  expenseReport, financialReport, globalSearch, returnImpact
};
