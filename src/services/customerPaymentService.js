const mongoose = require('mongoose');
const CustomerPayment = require('../models/CustomerPayment');
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const Sale = require('../models/Sale');
const FinancialLedger = require('../models/FinancialLedger');
const AppError = require('../utils/AppError');
const { withTransaction } = require('./transactionService');
const { nextNumber } = require('./documentNumberService');
const { pagination, pageResult } = require('../utils/pagination');

function normalizeAllocations(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((a) => a && a.sale && Number(a.amountMinor) > 0).map((a) => ({ sale: a.sale, amountMinor: Number(a.amountMinor) }));
}

async function create(input, actor) {
  return withTransaction(async (session) => {
    const customer = await Customer.findById(input.customer).select('+receivableBalanceMinor').session(session);
    if (!customer || customer.isWalkIn || !customer.isActive) throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
    const amountMinor = Number(input.amountMinor);
    if (!Number.isInteger(amountMinor) || amountMinor < 1) throw new AppError('Payment amount is invalid', 422, 'INVALID_AMOUNT');
    const allocations = normalizeAllocations(input.allocations);
    const allocatedTotal = allocations.reduce((s, a) => s + a.amountMinor, 0);
    if (allocatedTotal > amountMinor) throw new AppError('Allocations exceed payment amount', 422, 'OVER_ALLOCATION');

    // Validate and apply allocations
    const saleIds = allocations.map((a) => a.sale);
    if (new Set(saleIds.map(String)).size !== saleIds.length) throw new AppError('Duplicate invoice allocation', 422, 'DUPLICATE_ALLOCATION');
    for (const alloc of allocations) {
      const sale = await Sale.findById(alloc.sale).session(session);
      if (!sale || String(sale.customer) !== String(customer._id)) throw new AppError('Allocated invoice is invalid for this customer', 422, 'INVALID_ALLOCATION');
      if (!['confirmed', 'partially_returned'].includes(sale.status)) throw new AppError(`Invoice ${sale.invoiceNumber} cannot receive payment`, 409, 'INVOICE_NOT_PAYABLE');
      if (alloc.amountMinor > sale.outstandingMinor) throw new AppError(`Allocation exceeds outstanding for ${sale.invoiceNumber}`, 422, 'OVER_ALLOCATION');
      sale.paidMinor += alloc.amountMinor;
      sale.outstandingMinor -= alloc.amountMinor;
      sale.paymentStatus = sale.outstandingMinor <= 0 ? 'paid' : 'partial';
      await sale.save({ session });
    }

    const unallocatedMinor = amountMinor - allocatedTotal;
    // Unallocated payment reduces customer receivable as advance/unapplied? Spec says "payment allocation against outstanding invoices" - allow unallocated only if it doesn't exceed receivable? Better keep simple: require full allocation or allow unallocated reducing balance.
    if (unallocatedMinor > 0 && unallocatedMinor > customer.receivableBalanceMinor - allocatedTotal) {
      throw new AppError('Unallocated amount exceeds customer receivable', 422, 'OVER_ALLOCATION');
    }

    const previousBalance = customer.receivableBalanceMinor;
    customer.receivableBalanceMinor = Math.max(0, customer.receivableBalanceMinor - amountMinor);
    await customer.save({ session });

    const receiptNumber = await nextNumber('customer_receipt', { prefix: 'RCPT-', padding: 6, session });
    const [payment] = await CustomerPayment.create([{ receiptNumber, customer: customer._id, amountMinor, paymentMethod: input.paymentMethod, paymentDate: input.paymentDate || new Date(), allocations, unallocatedMinor, notes: input.notes || '', status: 'posted', createdBy: actor._id }], { session, ordered: true });

    await CustomerLedger.create([{ customer: customer._id, type: 'payment', creditMinor: amountMinor, resultingBalanceMinor: customer.receivableBalanceMinor, payment: payment._id, reference: receiptNumber, notes: input.notes || 'Customer payment', recordedBy: actor._id }], { session, ordered: true });
    await FinancialLedger.create([{ account: 'customer_collection', direction: 'debit', amountMinor, sourceType: 'CustomerPayment', sourceId: payment._id, reference: receiptNumber, customer: customer._id, occurredAt: input.paymentDate || new Date(), recordedBy: actor._id, notes: 'Customer payment received' },
      ...(allocatedTotal > 0 ? [{ account: 'customer_receivable', direction: 'credit', amountMinor: allocatedTotal, sourceType: 'CustomerPayment', sourceId: payment._id, reference: receiptNumber, customer: customer._id, occurredAt: input.paymentDate || new Date(), recordedBy: actor._id, notes: 'Allocated to invoices' }] : []),
      ...(unallocatedMinor > 0 ? [{ account: 'customer_receivable', direction: 'credit', amountMinor: unallocatedMinor, sourceType: 'CustomerPayment', sourceId: payment._id, reference: receiptNumber, customer: customer._id, occurredAt: input.paymentDate || new Date(), recordedBy: actor._id, notes: 'Unallocated payment' }] : [])
    ], { session, ordered: true });

    return payment;
  });
}

async function reverse(id, reason, actor) {
  return withTransaction(async (session) => {
    const payment = await CustomerPayment.findById(id).session(session);
    if (!payment) throw new AppError('Payment not found', 404, 'PAYMENT_NOT_FOUND');
    if (payment.status !== 'posted') throw new AppError('Payment already reversed', 409, 'PAYMENT_ALREADY_REVERSED');
    const customer = await Customer.findById(payment.customer).select('+receivableBalanceMinor').session(session);
    if (!customer) throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');

    // Restore allocations
    for (const alloc of payment.allocations) {
      const sale = await Sale.findById(alloc.sale).session(session);
      if (!sale) throw new AppError('Allocated invoice not found', 404, 'SALE_NOT_FOUND');
      if (sale.paidMinor < alloc.amountMinor) throw new AppError(`Cannot reverse payment: ${sale.invoiceNumber} has conflicting payments`, 409, 'REVERSAL_CONFLICT');
      sale.paidMinor -= alloc.amountMinor;
      sale.outstandingMinor += alloc.amountMinor;
      sale.paymentStatus = sale.outstandingMinor <= 0 ? 'paid' : sale.paidMinor > 0 ? 'partial' : 'unpaid';
      if (sale.status === 'returned' || sale.status === 'partially_returned') { /* keep status */ }
      await sale.save({ session });
    }

    customer.receivableBalanceMinor += payment.amountMinor;
    await customer.save({ session });
    payment.status = 'reversed'; payment.reversedAt = new Date(); payment.reversedBy = actor._id; payment.reversalReason = reason;
    await payment.save({ session });

    await CustomerLedger.create([{ customer: customer._id, type: 'payment_reversal', debitMinor: payment.amountMinor, resultingBalanceMinor: customer.receivableBalanceMinor, payment: payment._id, reference: payment.receiptNumber, notes: reason, recordedBy: actor._id }], { session, ordered: true });
    await FinancialLedger.create([
      { account: 'customer_collection', direction: 'credit', amountMinor: payment.amountMinor, sourceType: 'CustomerPayment', sourceId: payment._id, reference: payment.receiptNumber, customer: customer._id, occurredAt: new Date(), recordedBy: actor._id, notes: `Payment reversal: ${reason}` },
      { account: 'customer_receivable', direction: 'debit', amountMinor: payment.amountMinor, sourceType: 'CustomerPayment', sourceId: payment._id, reference: payment.receiptNumber, customer: customer._id, occurredAt: new Date(), recordedBy: actor._id, notes: `Payment reversal: ${reason}` }
    ], { session, ordered: true });
    return payment;
  });
}

async function list(query) {
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = {};
  if (query.customer) filter.customer = query.customer;
  if (query.status) filter.status = query.status;
  const [items, total] = await Promise.all([
    CustomerPayment.find(filter).populate('customer', 'name phone').populate('createdBy', 'name').sort({ paymentDate: -1 }).skip(skip).limit(limit),
    CustomerPayment.countDocuments(filter)
  ]);
  return pageResult(items, total, page, limit);
}

async function get(id) {
  const payment = await CustomerPayment.findById(id).populate('customer', 'name phone address').populate('allocations.sale', 'invoiceNumber totalMinor paidMinor outstandingMinor').populate('createdBy reversedBy', 'name');
  if (!payment) throw new AppError('Payment not found', 404, 'PAYMENT_NOT_FOUND');
  return payment;
}

module.exports = { create, reverse, list, get };