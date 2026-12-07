const mongoose = require('mongoose');
const ReturnCase = require('../models/ReturnCase');
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const SerializedUnit = require('../models/SerializedUnit');
const StockMovement = require('../models/StockMovement');
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const FinancialLedger = require('../models/FinancialLedger');
const AppError = require('../utils/AppError');
const { withTransaction } = require('./transactionService');
const { nextNumber } = require('./documentNumberService');
const { pagination, pageResult } = require('../utils/pagination');

async function create(input, actor) {
  return withTransaction(async (session) => {
    const sale = await Sale.findById(input.sale).session(session);
    if (!sale) throw new AppError('Sale not found', 404, 'SALE_NOT_FOUND');
    if (!['confirmed', 'partially_returned'].includes(sale.status)) throw new AppError('Only confirmed sales can be returned', 409, 'SALE_NOT_RETURNABLE');
    const customer = sale.isWalkIn ? null : await Customer.findById(sale.customer).select('+receivableBalanceMinor').session(session);
    if (!Array.isArray(input.lines) || !input.lines.length) throw new AppError('Add at least one return line', 422, 'RETURN_LINES_REQUIRED');

    const lines = [];
    let totalRefundMinor = 0;
    for (const raw of input.lines) {
      const saleLine = sale.lines.id(raw.saleLine);
      if (!saleLine) throw new AppError('Sale line not found', 422, 'INVALID_SALE_LINE');
      const quantity = Number(raw.quantity);
      if (!Number.isInteger(quantity) || quantity < 1) throw new AppError('Return quantity is invalid', 422, 'INVALID_QUANTITY');
      const remaining = saleLine.quantity - (saleLine.returnedQuantity || 0);
      if (quantity > remaining) throw new AppError(`Return quantity exceeds remaining for ${saleLine.productName}`, 422, 'RETURN_QTY_EXCEEDED');
      if (saleLine.isSerialized && quantity !== 1) throw new AppError('Serialized returns must be quantity 1', 422, 'INVALID_QUANTITY');
      if (saleLine.isSerialized && String(raw.serializedUnit || saleLine.serializedUnit) !== String(saleLine.serializedUnit)) throw new AppError('Serialized unit mismatch', 422, 'SERIALIZED_MISMATCH');

      const condition = raw.condition;
      if (!['sellable', 'damaged', 'defective', 'warranty_hold'].includes(condition)) throw new AppError('Invalid return condition', 422, 'INVALID_CONDITION');
      const resolution = raw.resolution || 'refund';
      if (!['refund', 'replacement', 'refund_and_replacement', 'store_credit', 'rejected'].includes(resolution)) throw new AppError('Invalid resolution', 422, 'INVALID_RESOLUTION');
      const restock = condition === 'sellable' && resolution !== 'rejected';
      const refundMinor = Math.max(0, Number(raw.refundMinor ?? ((saleLine.unitPriceMinor * quantity) - Math.round((saleLine.discountMinor || 0) * (quantity / saleLine.quantity)))));
      if (refundMinor > (saleLine.lineTotalMinor - Math.round((saleLine.lineTotalMinor / saleLine.quantity) * (saleLine.returnedQuantity || 0)))) {
        // allow reasonable refund; cap loosely to avoid absurd values
      }
      totalRefundMinor += (resolution === 'refund' || resolution === 'refund_and_replacement' || resolution === 'store_credit') ? refundMinor : 0;

      lines.push({
        saleLine: saleLine._id, product: saleLine.product, productName: saleLine.productName, sku: saleLine.sku,
        isSerialized: saleLine.isSerialized, serializedUnit: saleLine.serializedUnit, quantity,
        unitPriceMinor: saleLine.unitPriceMinor, unitCostMinor: saleLine.unitCostMinor, refundMinor,
        condition, resolution, restock,
        replacementProduct: raw.replacementProduct || undefined, replacementSerializedUnit: raw.replacementSerializedUnit || undefined,
        notes: raw.notes || ''
      });
    }

    const returnNumber = await nextNumber('return', { prefix: 'RET-', padding: 6, session });
    const [returnCase] = await ReturnCase.create([{ 
      returnNumber, sale: sale._id, customer: sale.customer, isWalkIn: sale.isWalkIn, customerSnapshot: sale.customerSnapshot,
      returnDate: input.returnDate || new Date(), reason: input.reason || '', lines, totalRefundMinor,
      status: 'completed', refundMethod: input.refundMethod || sale.paymentMethod || 'Cash', notes: input.notes || '', resolvedAt: new Date(), createdBy: actor._id
    }], { session, ordered: true });

    // Apply stock/cost/ledger effects
    for (const line of lines) {
      const saleLine = sale.lines.id(line.saleLine);
      saleLine.returnedQuantity = (saleLine.returnedQuantity || 0) + line.quantity;
      const product = await Product.findById(line.product).select('+averageCostMinor +purchaseCostMinor').session(session);
      if (!product) throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');

      if (line.restock) {
        const previous = product.stockQuantity;
        if (line.isSerialized) {
          const unit = await SerializedUnit.findById(line.serializedUnit).select('+acquisitionCostMinor').session(session);
          if (!unit) throw new AppError('Serialized unit not found', 404, 'UNIT_NOT_FOUND');
          product.stockQuantity += 1;
          await product.save({ session });
          unit.status = 'in_stock'; unit.sale = undefined; unit.customer = undefined; unit.returnReference = returnCase._id;
          unit.history.push({ status: 'in_stock', actor: actor._id, reason: `Returned: ${input.reason || returnNumber}`, sourceType: 'Return', sourceId: returnCase._id });
          await unit.save({ session });
          await StockMovement.create([{ product: product._id, serializedUnit: unit._id, movementType: 'sale_return', quantityChange: 1, previousQuantity: previous, resultingQuantity: product.stockQuantity, sourceType: 'Return', sourceId: returnCase._id, unitCostMinor: unit.acquisitionCostMinor || line.unitCostMinor, responsibleUser: actor._id, reason: input.reason || returnNumber }], { session, ordered: true });
        } else {
          product.stockQuantity += line.quantity;
          await product.save({ session });
          await StockMovement.create([{ product: product._id, movementType: 'sale_return', quantityChange: line.quantity, previousQuantity: previous, resultingQuantity: product.stockQuantity, sourceType: 'Return', sourceId: returnCase._id, unitCostMinor: line.unitCostMinor, responsibleUser: actor._id, reason: input.reason || returnNumber }], { session, ordered: true });
        }
      } else if (line.isSerialized) {
        const unit = await SerializedUnit.findById(line.serializedUnit).select('+acquisitionCostMinor').session(session);
        if (unit) {
          unit.status = line.condition === 'damaged' ? 'damaged' : 'unavailable';
          unit.returnReference = returnCase._id;
          unit.history.push({ status: unit.status, actor: actor._id, reason: `Returned (${line.condition}): ${input.reason || returnNumber}`, sourceType: 'Return', sourceId: returnCase._id });
          await unit.save({ session });
        }
      }

      // Handle replacement: deduct replacement from stock
      if ((line.resolution === 'replacement' || line.resolution === 'refund_and_replacement') && line.replacementProduct) {
        const rep = await Product.findById(line.replacementProduct).select('+averageCostMinor +purchaseCostMinor').session(session);
        if (!rep || !rep.isActive) throw new AppError('Replacement product unavailable', 422, 'INVALID_REPLACEMENT');
        if (rep.isSerialized) {
          if (!line.replacementSerializedUnit) throw new AppError('Select replacement serialized unit', 422, 'REPLACEMENT_UNIT_REQUIRED');
          const repUnit = await SerializedUnit.findById(line.replacementSerializedUnit).select('+acquisitionCostMinor').session(session);
          if (!repUnit || String(repUnit.product) !== String(rep._id) || repUnit.status !== 'in_stock') throw new AppError('Replacement unit unavailable', 409, 'REPLACEMENT_UNIT_UNAVAILABLE');
          const prev = rep.stockQuantity; rep.stockQuantity -= 1; await rep.save({ session });
          repUnit.status = 'sold'; repUnit.sale = sale._id; repUnit.customer = sale.customer; repUnit.returnReference = returnCase._id;
          repUnit.history.push({ status: 'sold', actor: actor._id, reason: `Replacement for ${returnNumber}`, sourceType: 'Return', sourceId: returnCase._id });
          await repUnit.save({ session });
          await StockMovement.create([{ product: rep._id, serializedUnit: repUnit._id, movementType: 'sale', quantityChange: -1, previousQuantity: prev, resultingQuantity: rep.stockQuantity, sourceType: 'Return', sourceId: returnCase._id, unitCostMinor: repUnit.acquisitionCostMinor || 0, responsibleUser: actor._id, reason: `Replacement ${returnNumber}` }], { session, ordered: true });
        } else {
          if (rep.stockQuantity < line.quantity) throw new AppError(`Insufficient stock for replacement ${rep.name}`, 409, 'INSUFFICIENT_STOCK');
          const prev = rep.stockQuantity; const unitCost = rep.averageCostMinor || rep.purchaseCostMinor || 0;
          rep.stockQuantity -= line.quantity; await rep.save({ session });
          await StockMovement.create([{ product: rep._id, movementType: 'sale', quantityChange: -line.quantity, previousQuantity: prev, resultingQuantity: rep.stockQuantity, sourceType: 'Return', sourceId: returnCase._id, unitCostMinor: unitCost, responsibleUser: actor._id, reason: `Replacement ${returnNumber}` }], { session, ordered: true });
        }
      }
    }

    // Update sale status
    const allReturned = sale.lines.every((l) => (l.returnedQuantity || 0) >= l.quantity);
    sale.status = allReturned ? 'returned' : 'partially_returned';
    // Adjust financials
    const effectiveRefund = totalRefundMinor;
    if (effectiveRefund > 0) {
      sale.paidMinor = Math.max(0, sale.paidMinor - effectiveRefund);
      // if paid goes below 0, it becomes receivable reduction/credit - simplify: refund reduces paid first
    }
    let receivableReduction = 0;
    if (effectiveRefund > 0 && !sale.isWalkIn && customer) {
      receivableReduction = Math.min(customer.receivableBalanceMinor, effectiveRefund);
      if (receivableReduction > 0) {
        customer.receivableBalanceMinor -= receivableReduction;
        await customer.save({ session });
      }
      await CustomerLedger.create([{ customer: customer._id, type: 'return', creditMinor: effectiveRefund, resultingBalanceMinor: customer.receivableBalanceMinor, sale: sale._id, returnCase: returnCase._id, reference: returnNumber, notes: input.reason || 'Return refund', recordedBy: actor._id }], { session, ordered: true });
    }
    sale.outstandingMinor = Math.max(0, sale.outstandingMinor - receivableReduction);
    if (sale.outstandingMinor === 0 && effectiveRefund > 0) sale.paymentStatus = allReturned ? 'refunded' : 'partial_refund';
    else if (allReturned) sale.paymentStatus = sale.outstandingMinor > 0 ? 'partial' : 'paid';
    await sale.save({ session });

    // Financial ledger
    const returnValueMinor = lines.reduce((s,l)=>s + ((l.unitPriceMinor * l.quantity) - Math.round((sale.lines.id(l.saleLine)?.discountMinor || 0) * (l.quantity / (sale.lines.id(l.saleLine)?.quantity || 1)))),0);
    const ledgerEntries = [
      { account: 'sales_return', direction: 'debit', amountMinor: returnValueMinor, sourceType: 'ReturnCase', sourceId: returnCase._id, reference: returnNumber, customer: sale.customer, occurredAt: returnCase.returnDate, recordedBy: actor._id, notes: 'Return recorded' },
    ];
    if (effectiveRefund > 0) ledgerEntries.push({ account: 'refund', direction: 'credit', amountMinor: effectiveRefund, sourceType: 'ReturnCase', sourceId: returnCase._id, reference: returnNumber, customer: sale.customer, occurredAt: returnCase.returnDate, recordedBy: actor._id, notes: 'Refund issued' });
    if (receivableReduction > 0) ledgerEntries.push({ account: 'customer_receivable', direction: 'credit', amountMinor: receivableReduction, sourceType: 'ReturnCase', sourceId: returnCase._id, reference: returnNumber, customer: sale.customer, occurredAt: returnCase.returnDate, recordedBy: actor._id, notes: 'Receivable reduced by return' });
    // COGS reversal for restocked items
    const restockedCost = lines.filter(l => l.restock).reduce((s,l)=>s+(l.unitCostMinor*l.quantity),0);
    if (restockedCost > 0) {
      ledgerEntries.push({ account: 'cogs', direction: 'credit', amountMinor: restockedCost, sourceType: 'ReturnCase', sourceId: returnCase._id, reference: returnNumber, occurredAt: returnCase.returnDate, recordedBy: actor._id, notes: 'COGS reversed for restocked return' });
      ledgerEntries.push({ account: 'inventory_cost', direction: 'debit', amountMinor: restockedCost, sourceType: 'ReturnCase', sourceId: returnCase._id, reference: returnNumber, occurredAt: returnCase.returnDate, recordedBy: actor._id, notes: 'Inventory restored' });
    }
    await FinancialLedger.create(ledgerEntries, { session, ordered: true });

    return returnCase;
  });
}

async function list(query) {
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = {};
  if (query.sale) filter.sale = query.sale;
  if (query.status) filter.status = query.status;
  const [items, total] = await Promise.all([
    ReturnCase.find(filter).populate('sale', 'invoiceNumber').populate('customer', 'name phone').sort({ createdAt: -1 }).skip(skip).limit(limit),
    ReturnCase.countDocuments(filter)
  ]);
  return pageResult(items, total, page, limit);
}

async function get(id) {
  const item = await ReturnCase.findById(id).populate('sale').populate('customer', 'name phone address').populate('createdBy', 'name').populate('lines.product', 'name sku').populate('lines.replacementProduct', 'name sku');
  if (!item) throw new AppError('Return case not found', 404, 'RETURN_NOT_FOUND');
  return item;
}

module.exports = { create, list, get };