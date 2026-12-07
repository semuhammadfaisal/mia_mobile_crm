const OperationsRecord = require('../models/OperationsRecord');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { FEATURES } = require('../config/operations');
const { nextNumber } = require('./documentNumberService');
const audit = require('./auditService');
const AppError = require('../utils/AppError');

function feature(module) {
  const value = FEATURES[module];
  if (!value) throw new AppError('Unknown operations module', 404, 'MODULE_NOT_FOUND');
  return value;
}

function cleanDetails(body, allowed) {
  return Object.fromEntries(allowed.map((key) => [key, String(body[key] || '').trim()]).filter(([, value]) => value !== ''));
}

async function dashboard() {
  const rows = await OperationsRecord.aggregate([{ $group: { _id: '$module', total: { $sum: 1 }, open: { $sum: { $cond: [{ $in: ['$status', ['completed','closed','paid','delivered','cancelled','rejected','inactive','posted','settled','synced']] }, 0, 1] } } } }]);
  const counts = Object.fromEntries(rows.map((row) => [row._id, row]));
  return Object.entries(FEATURES).map(([key, config]) => ({ key, ...config, total: counts[key]?.total || 0, open: counts[key]?.open || 0 }));
}

async function list(module, query = {}) {
  const config = feature(module); const filter = { module };
  if (query.status && config.statuses.includes(query.status)) filter.status = query.status;
  if (query.q) { const q = String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); filter.$or = [{ title: { $regex: q, $options: 'i' } }, { reference: { $regex: q, $options: 'i' } }]; }
  const page = Math.max(1, Number(query.page) || 1); const limit = 25;
  const [items, total] = await Promise.all([OperationsRecord.find(filter).populate('customer supplier product assignedTo').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), OperationsRecord.countDocuments(filter)]);
  return { config, items, pagination: { page, pages: Math.max(1, Math.ceil(total / limit)), total, hasPrev: page > 1, hasNext: page * limit < total } };
}

async function formOptions() {
  const [customers, suppliers, products, users] = await Promise.all([
    Customer.find({ isActive: true, isWalkIn: false }).select('name phone').sort('name').limit(500),
    Supplier.find({ isActive: true }).select('name').sort('name').limit(500),
    Product.find({ isActive: true }).select('name sku').sort('name').limit(1000),
    User.find({ isActive: true }).select('name').sort('name').limit(200)
  ]);
  return { customers, suppliers, products, users };
}

async function create(module, body, actor, req) {
  const config = feature(module);
  const amountMinor = Math.round((Number(body.amount) || 0) * 100); const paidMinor = Math.round((Number(body.paid) || 0) * 100);
  if (!String(body.title || '').trim()) throw new AppError('Title is required', 422, 'TITLE_REQUIRED');
  if (paidMinor > amountMinor && amountMinor > 0) throw new AppError('Paid amount cannot exceed total amount', 422, 'INVALID_PAYMENT');
  const status = config.statuses.includes(body.status) ? body.status : config.statuses[0];
  const details = cleanDetails(body, config.fields);
  const number = (key) => Number(details[key] || 0);
  if (module === 'accounting') {
    if (number('debit') <= 0 || number('debit') !== number('credit')) throw new AppError('Journal debit and credit must be equal and greater than zero', 422, 'UNBALANCED_JOURNAL');
  }
  if (module === 'shifts') details.variance = String(number('countedCash') - number('expectedCash'));
  if (module === 'stocktakes') details.variance = String(number('countedQty') - number('expectedQty'));
  if (module === 'trade_ins' && ['accepted','stocked'].includes(status) && !details.imei) throw new AppError('IMEI is required for an accepted trade-in', 422, 'IMEI_REQUIRED');
  const reference = await nextNumber(`operations_${module}`, { prefix: config.prefix, padding: 6 });
  const record = await OperationsRecord.create({ module, reference, title: body.title, status, customer: body.customer || undefined, supplier: body.supplier || undefined, product: body.product || undefined, assignedTo: body.assignedTo || undefined, branchCode: body.branchCode, amountMinor, paidMinor, dueDate: body.dueDate || undefined, scheduledAt: body.scheduledAt || undefined, notes: body.notes, details, history: [{ status, note: 'Created', by: actor._id }], createdBy: actor._id });
  await audit.record({ req, actor, action: `operations.${module}.create`, entityType: 'OperationsRecord', entityId: record._id, changes: { reference, status } });
  return record;
}

async function get(id) {
  const record = await OperationsRecord.findById(id).populate('customer supplier product assignedTo history.by');
  if (!record) throw new AppError('Operations record not found', 404, 'RECORD_NOT_FOUND');
  return { record, config: feature(record.module) };
}

async function updateStatus(id, status, note, actor, req) {
  const record = await OperationsRecord.findById(id);
  if (!record) throw new AppError('Operations record not found', 404, 'RECORD_NOT_FOUND');
  const config = feature(record.module);
  if (!config.statuses.includes(status)) throw new AppError('Invalid status for this module', 422, 'INVALID_STATUS');
  const before = record.status; record.status = status; record.updatedBy = actor._id; record.history.push({ status, note, by: actor._id }); await record.save();
  await audit.record({ req, actor, action: `operations.${record.module}.status`, entityType: 'OperationsRecord', entityId: record._id, changes: { before, after: status } });
  return record;
}

async function auditLogs(query = {}) {
  const filter = {}; if (query.action) filter.action = { $regex: String(query.action).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const items = await AuditLog.find(filter).populate('actor', 'name email').sort({ createdAt: -1 }).limit(200);
  return { items };
}

module.exports = { dashboard, list, formOptions, create, get, updateStatus, auditLogs, feature };
