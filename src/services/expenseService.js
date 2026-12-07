const ExpenseCategory = require('../models/ExpenseCategory');
const Expense = require('../models/Expense');
const FinancialLedger = require('../models/FinancialLedger');
const AppError = require('../utils/AppError');
const { withTransaction } = require('./transactionService');
const { nextNumber } = require('./documentNumberService');
const { pagination, pageResult } = require('../utils/pagination');

async function listCategories() { return ExpenseCategory.find().sort({ name: 1 }); }
async function createCategory(input, actor) {
  try { return await ExpenseCategory.create({ ...input, createdBy: actor._id }); }
  catch (e) { if (e.code === 11000) throw new AppError('Expense category already exists', 409, 'CATEGORY_EXISTS'); throw e; }
}
async function updateCategory(id, input) {
  const cat = await ExpenseCategory.findById(id);
  if (!cat) throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
  if (input.name !== undefined) cat.name = input.name;
  if (input.description !== undefined) cat.description = input.description;
  if (input.isActive !== undefined) cat.isActive = input.isActive;
  return cat.save();
}

async function list(query) {
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.category) filter.category = query.category;
  if (query.from || query.to) {
    filter.expenseDate = {};
    if (query.from) filter.expenseDate.$gte = new Date(query.from);
    if (query.to) { const to = new Date(query.to); to.setHours(23,59,59,999); filter.expenseDate.$lte = to; }
  }
  const [items, total] = await Promise.all([
    Expense.find(filter).populate('category', 'name').populate('createdBy', 'name').sort({ expenseDate: -1 }).skip(skip).limit(limit),
    Expense.countDocuments(filter)
  ]);
  return pageResult(items, total, page, limit);
}

async function create(input, actor) {
  return withTransaction(async (session) => {
    const cat = await ExpenseCategory.findById(input.category).session(session);
    if (!cat || !cat.isActive) throw new AppError('Select an active expense category', 422, 'INVALID_CATEGORY');
    const amountMinor = Number(input.amountMinor);
    if (!Number.isInteger(amountMinor) || amountMinor < 1) throw new AppError('Expense amount is invalid', 422, 'INVALID_AMOUNT');
    const expenseNumber = await nextNumber('expense', { prefix: 'EXP-', padding: 6, session });
    const [expense] = await Expense.create([{ expenseNumber, category: cat._id, categoryName: cat.name, amountMinor, expenseDate: input.expenseDate || new Date(), paymentMethod: input.paymentMethod, description: input.description || '', reference: input.reference || '', status: 'posted', createdBy: actor._id }], { session, ordered: true });
    await FinancialLedger.create([{ account: 'expense', direction: 'debit', amountMinor, sourceType: 'Expense', sourceId: expense._id, reference: expenseNumber, occurredAt: expense.expenseDate, recordedBy: actor._id, notes: cat.name }], { session, ordered: true });
    return expense;
  });
}

async function update(id, input, actor) {
  return withTransaction(async (session) => {
    const expense = await Expense.findById(id).session(session);
    if (!expense) throw new AppError('Expense not found', 404, 'EXPENSE_NOT_FOUND');
    if (expense.status !== 'posted') throw new AppError('Reversed expenses cannot be edited', 409, 'EXPENSE_REVERSED');
    const cat = await ExpenseCategory.findById(input.category || expense.category).session(session);
    if (!cat || !cat.isActive) throw new AppError('Select an active expense category', 422, 'INVALID_CATEGORY');
    const amountMinor = Number(input.amountMinor);
    if (!Number.isInteger(amountMinor) || amountMinor < 1) throw new AppError('Expense amount is invalid', 422, 'INVALID_AMOUNT');
    // reverse old ledger, add new - simple controlled edit
    await FinancialLedger.create([{ account: 'expense', direction: 'credit', amountMinor: expense.amountMinor, sourceType: 'Expense', sourceId: expense._id, reference: expense.expenseNumber, occurredAt: new Date(), recordedBy: actor._id, notes: 'Expense edited - reversal of previous amount' }], { session, ordered: true });
    expense.category = cat._id; expense.categoryName = cat.name; expense.amountMinor = amountMinor;
    expense.expenseDate = input.expenseDate || expense.expenseDate; expense.paymentMethod = input.paymentMethod || expense.paymentMethod;
    expense.description = input.description ?? expense.description; expense.reference = input.reference ?? expense.reference; expense.updatedBy = actor._id;
    await expense.save({ session });
    await FinancialLedger.create([{ account: 'expense', direction: 'debit', amountMinor, sourceType: 'Expense', sourceId: expense._id, reference: expense.expenseNumber, occurredAt: expense.expenseDate, recordedBy: actor._id, notes: 'Expense edited - new amount' }], { session, ordered: true });
    return expense;
  });
}

async function reverse(id, reason, actor) {
  return withTransaction(async (session) => {
    const expense = await Expense.findById(id).session(session);
    if (!expense) throw new AppError('Expense not found', 404, 'EXPENSE_NOT_FOUND');
    if (expense.status !== 'posted') throw new AppError('Expense already reversed', 409, 'EXPENSE_ALREADY_REVERSED');
    expense.status = 'reversed'; expense.reversedAt = new Date(); expense.reversedBy = actor._id; expense.reversalReason = reason; expense.updatedBy = actor._id;
    await expense.save({ session });
    await FinancialLedger.create([{ account: 'expense', direction: 'credit', amountMinor: expense.amountMinor, sourceType: 'Expense', sourceId: expense._id, reference: expense.expenseNumber, occurredAt: new Date(), recordedBy: actor._id, notes: `Expense reversal: ${reason}` }], { session, ordered: true });
    return expense;
  });
}

async function get(id) {
  const expense = await Expense.findById(id).populate('category', 'name').populate('createdBy updatedBy reversedBy', 'name');
  if (!expense) throw new AppError('Expense not found', 404, 'EXPENSE_NOT_FOUND');
  return expense;
}

module.exports = { listCategories, createCategory, updateCategory, list, create, update, reverse, get };