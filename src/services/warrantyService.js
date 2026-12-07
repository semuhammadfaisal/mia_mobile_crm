const mongoose = require('mongoose');
const WarrantyCase = require('../models/WarrantyCase');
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
    if (!sale || sale.status === 'draft') throw new AppError('Confirmed sale not found', 404, 'SALE_NOT_FOUND');
    const saleLine = sale.lines.id(input.saleLine);
    if (!saleLine) throw new AppError('Sale line not found', 422, 'INVALID_SALE_LINE');
    if (saleLine.isSerialized && input.serializedUnit && String(input.serializedUnit) !== String(saleLine.serializedUnit)) throw new AppError('Serialized unit mismatch', 422, 'SERIALIZED_MISMATCH');
    const caseNumber = await nextNumber('warranty', { prefix: 'WAR-', padding: 6, session });
    const [item] = await WarrantyCase.create([{ 
      caseNumber, sale: sale._id, saleLine: saleLine._id, customer: sale.customer, customerSnapshot: sale.customerSnapshot,
      product: saleLine.product, serializedUnit: saleLine.serializedUnit || input.serializedUnit,
      issueDescription: input.issueDescription, status: 'open', resolution: 'pending', receivedDate: input.receivedDate || new Date(), createdBy: actor._id
    }], { session, ordered: true });
    if (item.serializedUnit) {
      const unit = await SerializedUnit.findById(item.serializedUnit).session(session);
      if (unit && unit.status === 'sold') {
        unit.status = 'under_warranty'; unit.warrantyReference = item._id;
        unit.history.push({ status: 'under_warranty', actor: actor._id, reason: input.issueDescription, sourceType: 'Warranty', sourceId: item._id });
        await unit.save({ session });
      }
    }
    return item;
  });
}

async function update(id, input, actor) {
  return withTransaction(async (session) => {
    const item = await WarrantyCase.findById(id).session(session);
    if (!item) throw new AppError('Warranty case not found', 404, 'WARRANTY_NOT_FOUND');
    if (['replaced', 'refunded', 'rejected', 'closed'].includes(item.status)) throw new AppError('Closed warranty cases cannot be modified', 409, 'WARRANTY_CLOSED');

    const status = input.status || item.status;
    const resolution = input.resolution || item.resolution;
    item.status = status; item.resolution = resolution;
    item.resolutionNotes = input.resolutionNotes ?? item.resolutionNotes;
    item.updatedBy = actor._id;

    // Handle resolution effects only on transition to resolved states
    const resolving = ['replaced', 'refunded', 'rejected', 'closed'].includes(status);
    if (resolving) {
      item.resolvedDate = new Date();
      if (resolution === 'replacement' && input.replacementProduct) {
        const rep = await Product.findById(input.replacementProduct).select('+averageCostMinor +purchaseCostMinor').session(session);
        if (!rep || !rep.isActive) throw new AppError('Replacement product unavailable', 422, 'INVALID_REPLACEMENT');
        if (rep.isSerialized) {
          if (!input.replacementSerializedUnit) throw new AppError('Select replacement serialized unit', 422, 'REPLACEMENT_UNIT_REQUIRED');
          const repUnit = await SerializedUnit.findById(input.replacementSerializedUnit).select('+acquisitionCostMinor').session(session);
          if (!repUnit || String(repUnit.product) !== String(rep._id) || repUnit.status !== 'in_stock') throw new AppError('Replacement unit unavailable', 409, 'REPLACEMENT_UNIT_UNAVAILABLE');
          const prev = rep.stockQuantity; rep.stockQuantity -= 1; await rep.save({ session });
          repUnit.status = 'sold'; repUnit.sale = item.sale; repUnit.customer = item.customer; repUnit.warrantyReference = item._id;
          repUnit.history.push({ status: 'sold', actor: actor._id, reason: `Warranty replacement ${item.caseNumber}`, sourceType: 'Warranty', sourceId: item._id });
          await repUnit.save({ session });
          await StockMovement.create([{ product: rep._id, serializedUnit: repUnit._id, movementType: 'warranty_out', quantityChange: -1, previousQuantity: prev, resultingQuantity: rep.stockQuantity, sourceType: 'Warranty', sourceId: item._id, unitCostMinor: repUnit.acquisitionCostMinor || 0, responsibleUser: actor._id, reason: item.caseNumber }], { session, ordered: true });
          item.replacementProduct = rep._id; item.replacementSerializedUnit = repUnit._id;
        } else {
          const qty = 1;
          if (rep.stockQuantity < qty) throw new AppError('Insufficient replacement stock', 409, 'INSUFFICIENT_STOCK');
          const prev = rep.stockQuantity; const unitCost = rep.averageCostMinor || rep.purchaseCostMinor || 0;
          rep.stockQuantity -= qty; await rep.save({ session });
          await StockMovement.create([{ product: rep._id, movementType: 'warranty_out', quantityChange: -qty, previousQuantity: prev, resultingQuantity: rep.stockQuantity, sourceType: 'Warranty', sourceId: item._id, unitCostMinor: unitCost, responsibleUser: actor._id, reason: item.caseNumber }], { session, ordered: true });
          item.replacementProduct = rep._id;
        }
      }
      if (resolution === 'refund') {
        const refundMinor = Number(input.refundMinor || 0);
        if (!Number.isInteger(refundMinor) || refundMinor < 0) throw new AppError('Refund amount is invalid', 422, 'INVALID_REFUND');
        item.refundMinor = refundMinor; item.refundMethod = input.refundMethod || 'Cash';
        if (refundMinor > 0) {
          await FinancialLedger.create([{ account: 'refund', direction: 'credit', amountMinor: refundMinor, sourceType: 'WarrantyCase', sourceId: item._id, reference: item.caseNumber, customer: item.customer, occurredAt: new Date(), recordedBy: actor._id, notes: 'Warranty refund' }], { session, ordered: true });
          if (item.customer) {
            const customer = await Customer.findById(item.customer).select('+receivableBalanceMinor').session(session);
            if (customer) {
              const reduction = Math.min(customer.receivableBalanceMinor, refundMinor);
              customer.receivableBalanceMinor -= reduction;
              await customer.save({ session });
              await CustomerLedger.create([{ customer: customer._id, type: 'refund', creditMinor: refundMinor, resultingBalanceMinor: customer.receivableBalanceMinor, sale: item.sale, reference: item.caseNumber, notes: 'Warranty refund', recordedBy: actor._id }], { session, ordered: true });
              if (reduction > 0) await FinancialLedger.create([{ account: 'customer_receivable', direction: 'credit', amountMinor: reduction, sourceType: 'WarrantyCase', sourceId: item._id, reference: item.caseNumber, customer: item.customer, occurredAt: new Date(), recordedBy: actor._id, notes: 'Receivable reduced by warranty refund' }], { session, ordered: true });
            }
          }
        }
      }
      // Update original serialized unit status if present
      if (item.serializedUnit) {
        const unit = await SerializedUnit.findById(item.serializedUnit).session(session);
        if (unit) {
          let nextStatus = 'sold';
          if (resolution === 'replacement' || resolution === 'refund') nextStatus = 'returned';
          if (resolution === 'rejected') nextStatus = 'sold';
          if (resolution === 'repair' || status === 'closed') nextStatus = 'sold';
          // if device was defective and kept, don't make sellable; keep unavailable
          if (input.originalUnitStatus === 'damaged') nextStatus = 'damaged';
          if (input.originalUnitStatus === 'unavailable') nextStatus = 'unavailable';
          unit.status = nextStatus;
          unit.history.push({ status: nextStatus, actor: actor._id, reason: input.resolutionNotes || `Warranty ${status}`, sourceType: 'Warranty', sourceId: item._id });
          await unit.save({ session });
        }
      }
    }
    await item.save({ session });
    return item;
  });
}

async function list(query) {
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.sale) filter.sale = query.sale;
  const [items, total] = await Promise.all([
    WarrantyCase.find(filter).populate('sale', 'invoiceNumber').populate('customer', 'name phone').populate('product', 'name sku').populate('serializedUnit', 'imei1 serialNumber').sort({ createdAt: -1 }).skip(skip).limit(limit),
    WarrantyCase.countDocuments(filter)
  ]);
  return pageResult(items, total, page, limit);
}
async function get(id) {
  const item = await WarrantyCase.findById(id).populate('sale', 'invoiceNumber saleDate').populate('customer', 'name phone address').populate('product', 'name sku').populate('serializedUnit', 'imei1 imei2 serialNumber status').populate('replacementProduct', 'name sku').populate('replacementSerializedUnit', 'imei1 serialNumber').populate('createdBy updatedBy', 'name');
  if (!item) throw new AppError('Warranty case not found', 404, 'WARRANTY_NOT_FOUND');
  return item;
}

module.exports = { create, update, list, get };