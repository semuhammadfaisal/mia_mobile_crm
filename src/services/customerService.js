const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const Sale = require('../models/Sale');
const CustomerPayment = require('../models/CustomerPayment');
const ReturnCase = require('../models/ReturnCase');
const WarrantyCase = require('../models/WarrantyCase');
const AppError = require('../utils/AppError');
const { withTransaction } = require('./transactionService');
const { pagination, pageResult } = require('../utils/pagination');

async function list(query, canViewFinancial = false) {
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = { isWalkIn: { $ne: true } };
  if (query.status === 'active') filter.isActive = true;
  if (query.status === 'inactive') filter.isActive = false;
  if (query.q) {
    const q = String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ name: { $regex: q, $options: 'i' } }, { phone: { $regex: q, $options: 'i' } }];
  }
  let find = Customer.find(filter).sort({ name: 1 }).skip(skip).limit(limit);
  if (canViewFinancial) find = find.select('+receivableBalanceMinor +openingBalanceMinor');
  const [items, total] = await Promise.all([find, Customer.countDocuments(filter)]);
  return pageResult(items, total, page, limit);
}

async function create(input, actor) {
  return withTransaction(async (session) => {
    const opening = Number(input.openingBalanceMinor || 0);
    if (opening < 0) throw new AppError('Opening balance cannot be negative', 422, 'INVALID_OPENING_BALANCE');
    const [customer] = await Customer.create([{ ...input, openingBalanceMinor: opening, receivableBalanceMinor: opening, isWalkIn: false, createdBy: actor._id }], { session, ordered: true });
    if (opening > 0) {
      await CustomerLedger.create([{ customer: customer._id, type: 'opening', debitMinor: opening, resultingBalanceMinor: opening, reference: 'Opening balance', notes: 'Approved opening balance', recordedBy: actor._id }], { session, ordered: true });
    }
    return customer;
  });
}

async function update(id, input, actor) {
  const customer = await Customer.findById(id).select('+receivableBalanceMinor');
  if (!customer || customer.isWalkIn) throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
  if (input.isActive === false && customer.receivableBalanceMinor > 0) throw new AppError('A customer with outstanding dues cannot be deactivated', 409, 'CUSTOMER_HAS_DUES');
  ['name', 'phone', 'address', 'notes', 'isActive'].forEach((f) => { if (input[f] !== undefined) customer[f] = input[f]; });
  customer.updatedBy = actor._id;
  return customer.save();
}

async function details(id, canViewFinancial = false) {
  let query = Customer.findById(id);
  if (canViewFinancial) query = query.select('+receivableBalanceMinor +openingBalanceMinor');
  const customer = await query;
  if (!customer || customer.isWalkIn) throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
  const [sales, payments, returns, warranties, ledger] = await Promise.all([
    Sale.find({ customer: id, status: { $ne: 'draft' } }).sort({ saleDate: -1 }).limit(100),
    canViewFinancial ? CustomerPayment.find({ customer: id }).sort({ paymentDate: -1 }).limit(100) : [],
    ReturnCase.find({ customer: id }).sort({ createdAt: -1 }).limit(50),
    WarrantyCase.find({ customer: id }).sort({ createdAt: -1 }).limit(50),
    canViewFinancial ? CustomerLedger.find({ customer: id }).populate('recordedBy', 'name').sort({ createdAt: -1 }).limit(200) : []
  ]);
  return { customer, sales, payments, returns, warranties, ledger };
}

async function getOrCreateWalkIn(session) {
  let customer = await Customer.findOne({ isWalkIn: true }).session(session || null);
  if (customer) return customer;
  const [created] = await Customer.create([{ name: 'Walk-in Customer', isWalkIn: true, isActive: true, phone: '', address: '' }], session ? { session, ordered: true } : undefined);
  return created;
}

async function search(term) {
  const q = String(term || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!q) return [];
  return Customer.find({ isWalkIn: { $ne: true }, isActive: true, $or: [{ name: { $regex: q, $options: 'i' } }, { phone: { $regex: q, $options: 'i' } }] }).limit(20).select('name phone address');
}

module.exports = { list, create, update, details, getOrCreateWalkIn, search };