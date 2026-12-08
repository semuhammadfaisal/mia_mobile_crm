const mongoose = require('mongoose');
const Sale = require('../models/Sale');
require('../models/ReturnCase');
require('../models/WarrantyCase');
const Product = require('../models/Product');
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const CustomerPayment = require('../models/CustomerPayment');
const SerializedUnit = require('../models/SerializedUnit');
const StockMovement = require('../models/StockMovement');
const FinancialLedger = require('../models/FinancialLedger');
const Settings = require('../models/Settings');
const AppError = require('../utils/AppError');
const { withTransaction } = require('./transactionService');
const { nextNumber } = require('./documentNumberService');
const { pagination, pageResult } = require('../utils/pagination');
const { getOrCreateWalkIn } = require('./customerService');

function moneyInt(value, name) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) throw new AppError(`${name} is invalid`, 422, 'INVALID_MONEY');
  return n;
}

function currencyContext(input = {}) {
  const currency = input.currency === 'MYR' ? 'MYR' : 'PKR';
  const myrToPkrRate = Number(input.myrToPkrRate || 1);
  if (!Number.isFinite(myrToPkrRate) || myrToPkrRate <= 0) throw new AppError('Enter a valid MYR to PKR exchange rate', 422, 'INVALID_EXCHANGE_RATE');
  return { currency, myrToPkrRate, toPkr: (minor) => currency === 'MYR' ? Math.round(Number(minor || 0) * myrToPkrRate) : Number(minor || 0) };
}

async function loadSettings(session) {
  return Settings.findOneAndUpdate({ singletonKey: 'business' }, { $setOnInsert: { singletonKey: 'business' } }, { upsert: true, new: true, setDefaultsOnInsert: true, session });
}

function computeTotals(lines, invoiceDiscountMinor, taxRate, taxEnabled) {
  const subtotalMinor = lines.reduce((s, l) => s + (l.quantity * l.unitPriceMinor), 0);
  const lineDiscountMinor = lines.reduce((s, l) => s + l.discountMinor, 0);
  if (invoiceDiscountMinor > subtotalMinor - lineDiscountMinor) throw new AppError('Invoice discount exceeds line total', 422, 'INVALID_DISCOUNT');
  const taxableBase = Math.max(0, subtotalMinor - lineDiscountMinor - invoiceDiscountMinor);
  const taxMinor = taxEnabled ? Math.round(taxableBase * (Number(taxRate || 0) / 100)) : 0;
  const totalMinor = taxableBase + taxMinor;
  const costOfGoodsSoldMinor = lines.reduce((s, l) => s + l.lineCostMinor, 0);
  return { subtotalMinor, lineDiscountMinor, discountMinor: invoiceDiscountMinor, taxMinor, totalMinor, costOfGoodsSoldMinor };
}

async function prepareLines(rawLines, session, context = currencyContext()) {
  if (!Array.isArray(rawLines) || !rawLines.length) throw new AppError('Add at least one sale line', 422, 'SALE_LINES_REQUIRED');
  const lines = [];
  const seenSerialized = new Set();
  for (const raw of rawLines) {
    const product = await Product.findById(raw.product).select('+averageCostMinor +purchaseCostMinor').session(session);
    if (!product || !product.isActive) throw new AppError('A selected product is unavailable', 422, 'INVALID_PRODUCT');
    const quantity = Number(raw.quantity);
    const originalUnitPriceMinor = moneyInt(raw.originalUnitPriceMinor ?? raw.unitPriceMinor, 'Unit price');
    const originalDiscountMinor = moneyInt((raw.originalDiscountMinor ?? raw.discountMinor) || 0, 'Line discount');
    const unitPriceMinor = context.toPkr(originalUnitPriceMinor);
    const discountMinor = context.toPkr(originalDiscountMinor);
    if (!Number.isInteger(quantity) || quantity < 1) throw new AppError('Quantity is invalid', 422, 'INVALID_QUANTITY');
    if (discountMinor > quantity * unitPriceMinor) throw new AppError(`Discount exceeds line amount for ${product.name}`, 422, 'INVALID_DISCOUNT');

    if (product.isSerialized) {
      if (quantity !== 1) throw new AppError(`Serialized product ${product.name} must be sold as quantity 1 per unit`, 422, 'SERIALIZED_QTY');
      const unitId = raw.serializedUnit;
      if (!unitId || !mongoose.isValidObjectId(unitId)) throw new AppError(`Select a serialized unit for ${product.name}`, 422, 'SERIALIZED_UNIT_REQUIRED');
      const key = String(unitId);
      if (seenSerialized.has(key)) throw new AppError('A serialized unit is selected more than once', 409, 'DUPLICATE_SERIALIZED_UNIT');
      seenSerialized.add(key);
      const unit = await SerializedUnit.findById(unitId).select('+acquisitionCostMinor').session(session);
      if (!unit || String(unit.product) !== String(product._id)) throw new AppError('Selected serialized unit is invalid', 422, 'INVALID_SERIALIZED_UNIT');
      if (unit.status !== 'in_stock') throw new AppError(`Serialized unit ${unit.imei1 || unit.serialNumber || unit.id} is not available`, 409, 'SERIALIZED_UNIT_UNAVAILABLE');
      const unitCostMinor = unit.acquisitionCostMinor || 0;
      const lineTotalMinor = (quantity * unitPriceMinor) - discountMinor;
      lines.push({
        product: product._id, productName: product.name, sku: product.sku, isSerialized: true,
        serializedUnit: unit._id, imei1: unit.imei1 || '', imei2: unit.imei2 || '', serialNumber: unit.serialNumber || '',
        quantity, unitPriceMinor, originalUnitPriceMinor, discountMinor, originalDiscountMinor, taxMinor: 0, lineTotalMinor, originalLineTotalMinor: (quantity * originalUnitPriceMinor) - originalDiscountMinor, unitCostMinor, lineCostMinor: unitCostMinor, returnedQuantity: 0, _defaultPriceMinor: product.sellingPriceMinor
      });
    } else {
      if (raw.serializedUnit) throw new AppError(`${product.name} is not serialized`, 422, 'UNEXPECTED_SERIALIZED_UNIT');
      if (product.stockQuantity < quantity) throw new AppError(`Insufficient stock for ${product.name}`, 409, 'INSUFFICIENT_STOCK');
      const unitCostMinor = product.averageCostMinor || product.purchaseCostMinor || 0;
      const lineTotalMinor = (quantity * unitPriceMinor) - discountMinor;
      lines.push({
        product: product._id, productName: product.name, sku: product.sku, isSerialized: false,
        quantity, unitPriceMinor, originalUnitPriceMinor, discountMinor, originalDiscountMinor, taxMinor: 0, lineTotalMinor, originalLineTotalMinor: (quantity * originalUnitPriceMinor) - originalDiscountMinor, unitCostMinor, lineCostMinor: unitCostMinor * quantity, returnedQuantity: 0, _defaultPriceMinor: product.sellingPriceMinor
      });
    }
  }
  return lines;
}

function paymentStatus(totalMinor, paidMinor) {
  if (paidMinor <= 0) return 'unpaid';
  if (paidMinor < totalMinor) return 'partial';
  return 'paid';
}

async function resolveCustomer(input, session) {
  if (input.isWalkIn) return { customer: await getOrCreateWalkIn(session), isWalkIn: true };
  if (!input.customer) throw new AppError('Select a customer or use walk-in', 422, 'CUSTOMER_REQUIRED');
  const customer = await Customer.findById(input.customer).select('+receivableBalanceMinor').session(session);
  if (!customer || !customer.isActive || customer.isWalkIn) throw new AppError('Selected customer is unavailable', 422, 'INVALID_CUSTOMER');
  return { customer, isWalkIn: false };
}

function assertSalePermissions({ actor, settings, lines, invoiceDiscountMinor, subtotalMinor, priceRoundingToleranceMinor = 0 }) {
  const perms = actor?.role?.permissions || actor?.permissions || [];
  const can = (p) => perms.includes(p);
  for (const line of lines) {
    if (line._defaultPriceMinor !== undefined && Math.abs(line.unitPriceMinor - line._defaultPriceMinor) > priceRoundingToleranceMinor && !can('sales.price_override') && !can('sales.manage')) {
      throw new AppError(`Selling price override requires permission for ${line.productName}`, 403, 'PRICE_OVERRIDE_REQUIRED');
    }
  }
  const totalDiscount = lines.reduce((s,l)=>s+l.discountMinor,0) + invoiceDiscountMinor;
  const pct = subtotalMinor > 0 ? (totalDiscount / subtotalMinor) * 100 : 0;
  if (settings.discount?.enabled === false && totalDiscount > 0) throw new AppError('Discounts are disabled', 403, 'DISCOUNT_DISABLED');
  if (pct > Number(settings.discount?.maximumPercent || 0) && !can('sales.discount_override') && !can('sales.approve') && !can('sales.manage')) throw new AppError('Discount exceeds maximum allowed', 403, 'DISCOUNT_EXCEEDS_MAX');
  if (pct > Number(settings.discount?.approvalAbovePercent || 0) && !can('sales.discount_override') && !can('sales.approve') && !can('sales.manage')) throw new AppError('Discount requires approval permission', 403, 'DISCOUNT_APPROVAL_REQUIRED');
}

async function createDraft(input, actor) {
  return withTransaction(async (session) => {
    const settings = await loadSettings(session);
    const { customer, isWalkIn } = await resolveCustomer(input, session);
    const context = currencyContext(input);
    const lines = await prepareLines(input.lines, session, context);
    const originalInvoiceDiscountMinor = moneyInt((input.originalDiscountMinor ?? input.discountMinor) || 0, 'Invoice discount');
    const invoiceDiscountMinor = context.toPkr(originalInvoiceDiscountMinor);
    const totals = computeTotals(lines, invoiceDiscountMinor, settings.tax.rate, settings.tax.enabled);
    const originalTotals = computeTotals(lines.map(l => ({ ...l, unitPriceMinor: l.originalUnitPriceMinor, discountMinor: l.originalDiscountMinor, lineCostMinor: 0 })), originalInvoiceDiscountMinor, settings.tax.rate, settings.tax.enabled);
    assertSalePermissions({ actor, settings, lines, invoiceDiscountMinor, subtotalMinor: totals.subtotalMinor, priceRoundingToleranceMinor: context.currency === 'MYR' ? Math.ceil(context.myrToPkrRate / 2) + 1 : 0 });
    // distribute tax proportionally to lines for record keeping
    const base = Math.max(0, totals.subtotalMinor - totals.lineDiscountMinor - totals.discountMinor);
    let allocatedTax = 0;
    lines.forEach((line, idx) => {
      const lineBase = (line.quantity * line.unitPriceMinor) - line.discountMinor;
      const share = idx === lines.length - 1 ? (totals.taxMinor - allocatedTax) : (base ? Math.round(totals.taxMinor * (lineBase / base)) : 0);
      line.taxMinor = Math.max(0, share);
      line.lineTotalMinor = lineBase + line.taxMinor;
      const originalLineBase = (line.quantity * line.originalUnitPriceMinor) - line.originalDiscountMinor;
      line.originalLineTotalMinor = originalLineBase + (base ? Math.round(originalTotals.taxMinor * (lineBase / base)) : 0);
      allocatedTax += line.taxMinor;
    });

    const originalPaidMinor = moneyInt((input.originalPaidMinor ?? input.paidMinor) || 0, 'Paid amount');
    const paidMinor = context.toPkr(originalPaidMinor);
    if (paidMinor > totals.totalMinor) throw new AppError('Paid amount cannot exceed total', 422, 'INVALID_PAYMENT');
    if (!isWalkIn && totals.totalMinor > paidMinor && !input.dueDate) {
      // due date optional but recommended; allow
    }
    if (isWalkIn && paidMinor < totals.totalMinor) throw new AppError('Walk-in customers cannot have credit sales', 422, 'WALKIN_CREDIT_NOT_ALLOWED');

    const invoiceNumber = await nextNumber('sale', { prefix: settings.invoice.prefix || 'INV-', padding: settings.invoice.padding || 6, session });
    const [sale] = await Sale.create([{ 
      invoiceNumber, customer: customer._id, isWalkIn, customerSnapshot: { name: customer.name, phone: customer.phone || '', address: customer.address || '' },
      saleDate: input.saleDate || new Date(), dueDate: input.dueDate || undefined,
      currency: context.currency, myrToPkrRate: context.myrToPkrRate,
      lines, ...totals, paidMinor, outstandingMinor: totals.totalMinor - paidMinor,
      originalSubtotalMinor: originalTotals.subtotalMinor, originalDiscountMinor: originalInvoiceDiscountMinor,
      originalTaxMinor: originalTotals.taxMinor, originalTotalMinor: originalTotals.totalMinor,
      originalPaidMinor, originalOutstandingMinor: originalTotals.totalMinor - originalPaidMinor,
      paymentStatus: paymentStatus(totals.totalMinor, paidMinor), paymentMethod: input.paymentMethod || '',
      status: 'draft', notes: input.notes || '', createdBy: actor._id
    }], { session, ordered: true });
    return sale;
  });
}async function updateDraft(id, input, actor) {
  return withTransaction(async (session) => {
    const sale = await Sale.findById(id).session(session);
    if (!sale) throw new AppError('Sale not found', 404, 'SALE_NOT_FOUND');
    if (sale.status !== 'draft') throw new AppError('Only draft sales can be edited', 409, 'SALE_LOCKED');
    const settings = await loadSettings(session);
    const { customer, isWalkIn } = await resolveCustomer(input, session);
    const context = currencyContext(input);
    const lines = await prepareLines(input.lines, session, context);
    const originalInvoiceDiscountMinor = moneyInt((input.originalDiscountMinor ?? input.discountMinor) || 0, 'Invoice discount');
    const invoiceDiscountMinor = context.toPkr(originalInvoiceDiscountMinor);
    const totals = computeTotals(lines, invoiceDiscountMinor, settings.tax.rate, settings.tax.enabled);
    const originalTotals = computeTotals(lines.map(l => ({ ...l, unitPriceMinor: l.originalUnitPriceMinor, discountMinor: l.originalDiscountMinor, lineCostMinor: 0 })), originalInvoiceDiscountMinor, settings.tax.rate, settings.tax.enabled);
    assertSalePermissions({ actor, settings, lines, invoiceDiscountMinor, subtotalMinor: totals.subtotalMinor, priceRoundingToleranceMinor: context.currency === 'MYR' ? Math.ceil(context.myrToPkrRate / 2) + 1 : 0 });
    const base = Math.max(0, totals.subtotalMinor - totals.lineDiscountMinor - totals.discountMinor);
    let allocatedTax = 0;
    lines.forEach((line, idx) => {
      const lineBase = (line.quantity * line.unitPriceMinor) - line.discountMinor;
      const share = idx === lines.length - 1 ? (totals.taxMinor - allocatedTax) : (base ? Math.round(totals.taxMinor * (lineBase / base)) : 0);
      line.taxMinor = Math.max(0, share); line.lineTotalMinor = lineBase + line.taxMinor; line.originalLineTotalMinor = ((line.quantity * line.originalUnitPriceMinor) - line.originalDiscountMinor) + (base ? Math.round(originalTotals.taxMinor * (lineBase / base)) : 0); allocatedTax += line.taxMinor;
    });
    const originalPaidMinor = moneyInt((input.originalPaidMinor ?? input.paidMinor) || 0, 'Paid amount');
    const paidMinor = context.toPkr(originalPaidMinor);
    if (paidMinor > totals.totalMinor) throw new AppError('Paid amount cannot exceed total', 422, 'INVALID_PAYMENT');
    if (isWalkIn && paidMinor < totals.totalMinor) throw new AppError('Walk-in customers cannot have credit sales', 422, 'WALKIN_CREDIT_NOT_ALLOWED');
    Object.assign(sale, {
      customer: customer._id, isWalkIn, customerSnapshot: { name: customer.name, phone: customer.phone || '', address: customer.address || '' },
      saleDate: input.saleDate || sale.saleDate, dueDate: input.dueDate || undefined,
      currency: context.currency, myrToPkrRate: context.myrToPkrRate,
      lines, ...totals, paidMinor, outstandingMinor: totals.totalMinor - paidMinor,
      originalSubtotalMinor: originalTotals.subtotalMinor, originalDiscountMinor: originalInvoiceDiscountMinor,
      originalTaxMinor: originalTotals.taxMinor, originalTotalMinor: originalTotals.totalMinor,
      originalPaidMinor, originalOutstandingMinor: originalTotals.totalMinor - originalPaidMinor,
      paymentStatus: paymentStatus(totals.totalMinor, paidMinor), paymentMethod: input.paymentMethod || '', notes: input.notes || '', updatedBy: actor._id
    });
    await sale.save({ session });
    return sale;
  });
}

async function confirm(id, actor) {
  return withTransaction(async (session) => {
    const sale = await Sale.findById(id).session(session);
    if (!sale) throw new AppError('Sale not found', 404, 'SALE_NOT_FOUND');
    if (sale.status !== 'draft') throw new AppError('Sale has already been processed', 409, 'SALE_ALREADY_PROCESSED');

    // Revalidate customer
    const customer = await Customer.findById(sale.customer).select('+receivableBalanceMinor').session(session);
    if (!customer) throw new AppError('Customer not found', 422, 'INVALID_CUSTOMER');
    if (!sale.isWalkIn && (!customer.isActive || customer.isWalkIn)) throw new AppError('Selected customer is unavailable', 422, 'INVALID_CUSTOMER');
    if (sale.isWalkIn && sale.outstandingMinor > 0) throw new AppError('Walk-in customers cannot have credit sales', 422, 'WALKIN_CREDIT_NOT_ALLOWED');

    // Revalidate and deduct stock
    for (const line of sale.lines) {
      const product = await Product.findById(line.product).select('+averageCostMinor +purchaseCostMinor').session(session);
      if (!product || !product.isActive) throw new AppError(`Product ${line.sku} is unavailable`, 409, 'PRODUCT_UNAVAILABLE');
      if (product.isSerialized) {
        const unit = await SerializedUnit.findById(line.serializedUnit).select('+acquisitionCostMinor').session(session);
        if (!unit || String(unit.product) !== String(product._id)) throw new AppError(`Serialized unit for ${line.productName} is invalid`, 409, 'INVALID_SERIALIZED_UNIT');
        if (unit.status !== 'in_stock') throw new AppError(`Serialized unit ${unit.imei1 || unit.serialNumber} is no longer available`, 409, 'SERIALIZED_UNIT_UNAVAILABLE');
        if (product.stockQuantity < 1) throw new AppError(`Insufficient stock for ${line.productName}`, 409, 'INSUFFICIENT_STOCK');
        const previous = product.stockQuantity;
        product.stockQuantity -= 1;
        await product.save({ session });
        unit.status = 'sold'; unit.sale = sale._id; unit.customer = sale.isWalkIn ? undefined : customer._id;
        unit.history.push({ status: 'sold', actor: actor._id, reason: `Sold on ${sale.invoiceNumber}`, sourceType: 'Sale', sourceId: sale._id });
        await unit.save({ session });
        await StockMovement.create([{ product: product._id, serializedUnit: unit._id, movementType: 'sale', quantityChange: -1, previousQuantity: previous, resultingQuantity: product.stockQuantity, sourceType: 'Sale', sourceId: sale._id, unitCostMinor: unit.acquisitionCostMinor || 0, responsibleUser: actor._id, reason: sale.invoiceNumber }], { session, ordered: true });
        line.unitCostMinor = unit.acquisitionCostMinor || 0; line.lineCostMinor = line.unitCostMinor;
      } else {
        if (product.stockQuantity < line.quantity) throw new AppError(`Insufficient stock for ${line.productName}`, 409, 'INSUFFICIENT_STOCK');
        const previous = product.stockQuantity;
        const unitCost = product.averageCostMinor || product.purchaseCostMinor || 0;
        product.stockQuantity -= line.quantity;
        await product.save({ session });
        await StockMovement.create([{ product: product._id, movementType: 'sale', quantityChange: -line.quantity, previousQuantity: previous, resultingQuantity: product.stockQuantity, sourceType: 'Sale', sourceId: sale._id, unitCostMinor: unitCost, responsibleUser: actor._id, reason: sale.invoiceNumber }], { session, ordered: true });
        line.unitCostMinor = unitCost; line.lineCostMinor = unitCost * line.quantity;
      }
    }

    // Recompute COGS from actual costs at confirmation
    sale.costOfGoodsSoldMinor = sale.lines.reduce((s, l) => s + l.lineCostMinor, 0);
    sale.status = 'confirmed';
    sale.confirmedAt = new Date();
    sale.confirmedBy = actor._id;

    // Customer receivable + payment records
    if (!sale.isWalkIn) {
      if (sale.outstandingMinor > 0) {
        customer.receivableBalanceMinor += sale.outstandingMinor;
        await customer.save({ session });
        await CustomerLedger.create([{ customer: customer._id, type: 'sale', debitMinor: sale.outstandingMinor, resultingBalanceMinor: customer.receivableBalanceMinor, sale: sale._id, reference: sale.invoiceNumber, notes: 'Sale outstanding', recordedBy: actor._id }], { session, ordered: true });
      }
      if (sale.paidMinor > 0) {
        const receiptNumber = await nextNumber('customer_receipt', { prefix: 'RCPT-', padding: 6, session });
        const [receipt] = await CustomerPayment.create([{ receiptNumber, customer: customer._id, amountMinor: sale.paidMinor, paymentMethod: sale.paymentMethod || 'Cash', paymentDate: sale.saleDate, allocations: [{ sale: sale._id, amountMinor: sale.paidMinor }], unallocatedMinor: 0, notes: `Initial payment for ${sale.invoiceNumber}`, status: 'posted', createdBy: actor._id }], { session, ordered: true });
        await FinancialLedger.create([{ account: 'customer_collection', direction: 'debit', amountMinor: sale.paidMinor, sourceType: 'CustomerPayment', sourceId: receipt._id, reference: receiptNumber, customer: customer._id, occurredAt: sale.saleDate, recordedBy: actor._id, notes: 'Initial sale payment' }], { session, ordered: true });
      }
    } else if (sale.paidMinor > 0) {
      await FinancialLedger.create([{ account: 'customer_collection', direction: 'debit', amountMinor: sale.paidMinor, sourceType: 'Sale', sourceId: sale._id, reference: sale.invoiceNumber, occurredAt: sale.saleDate, recordedBy: actor._id, notes: 'Walk-in cash collection' }], { session, ordered: true });
    }

    // Financial ledger: revenue, COGS, receivable
    await FinancialLedger.create([
      { account: 'sales_revenue', direction: 'credit', amountMinor: sale.totalMinor, sourceType: 'Sale', sourceId: sale._id, reference: sale.invoiceNumber, customer: sale.isWalkIn ? undefined : customer._id, occurredAt: sale.saleDate, recordedBy: actor._id },
      { account: 'cogs', direction: 'debit', amountMinor: sale.costOfGoodsSoldMinor, sourceType: 'Sale', sourceId: sale._id, reference: sale.invoiceNumber, customer: sale.isWalkIn ? undefined : customer._id, occurredAt: sale.saleDate, recordedBy: actor._id },
      { account: 'inventory_cost', direction: 'credit', amountMinor: sale.costOfGoodsSoldMinor, sourceType: 'Sale', sourceId: sale._id, reference: sale.invoiceNumber, occurredAt: sale.saleDate, recordedBy: actor._id },
      ...(sale.outstandingMinor > 0 ? [{ account: 'customer_receivable', direction: 'debit', amountMinor: sale.outstandingMinor, sourceType: 'Sale', sourceId: sale._id, reference: sale.invoiceNumber, customer: customer._id, occurredAt: sale.saleDate, recordedBy: actor._id }] : [])
    ], { session, ordered: true });

    await sale.save({ session });
    return sale;
  });
}
async function reverse(id, reason, actor) {
  return withTransaction(async (session) => {
    const sale = await Sale.findById(id).session(session);
    if (!sale) throw new AppError('Sale not found', 404, 'SALE_NOT_FOUND');
    if (sale.status === 'draft') {
      sale.status = 'cancelled'; sale.cancelledAt = new Date(); sale.cancelledBy = actor._id; sale.cancellationReason = reason || 'Draft cancelled';
      await sale.save({ session }); return sale;
    }
    if (sale.status !== 'confirmed') throw new AppError('Only confirmed sales can be reversed', 409, 'SALE_NOT_REVERSIBLE');
    const hasReturns = await mongoose.model('ReturnCase').exists({ sale: sale._id, status: { $in: ['approved', 'completed'] } }).session(session);
    if (hasReturns) throw new AppError('Sales with completed returns cannot be reversed; use return workflows', 409, 'SALE_HAS_RETURNS');
    const hasWarranty = await mongoose.model('WarrantyCase').exists({ sale: sale._id, status: { $nin: ['rejected', 'closed'] } }).session(session);
    if (hasWarranty) throw new AppError('Sales with active warranty cases cannot be reversed', 409, 'SALE_HAS_WARRANTY');

    // Restore stock
    for (const line of sale.lines) {
      const product = await Product.findById(line.product).select('+averageCostMinor +purchaseCostMinor').session(session);
      if (!product) throw new AppError(`Product ${line.productName} not found`, 404, 'PRODUCT_NOT_FOUND');
      const previous = product.stockQuantity;
      if (line.isSerialized) {
        const unit = await SerializedUnit.findById(line.serializedUnit).select('+acquisitionCostMinor').session(session);
        if (!unit || unit.status !== 'sold' || String(unit.sale) !== String(sale._id)) throw new AppError(`Serialized unit for ${line.productName} cannot be restored`, 409, 'SERIALIZED_UNIT_NOT_REVERSIBLE');
        product.stockQuantity += 1;
        // restore weighted average for non-serialized? serialized uses acquisition cost; avg unaffected by sale in our model
        await product.save({ session });
        unit.status = 'in_stock'; unit.sale = undefined; unit.customer = undefined;
        unit.history.push({ status: 'in_stock', actor: actor._id, reason: `Sale reversed: ${reason}`, sourceType: 'Sale', sourceId: sale._id });
        await unit.save({ session });
        await StockMovement.create([{ product: product._id, serializedUnit: unit._id, movementType: 'sale_return', quantityChange: 1, previousQuantity: previous, resultingQuantity: product.stockQuantity, sourceType: 'Sale', sourceId: sale._id, unitCostMinor: unit.acquisitionCostMinor || 0, responsibleUser: actor._id, reason: `Reversal: ${reason}` }], { session, ordered: true });
      } else {
        product.stockQuantity += line.quantity;
        await product.save({ session });
        await StockMovement.create([{ product: product._id, movementType: 'sale_return', quantityChange: line.quantity, previousQuantity: previous, resultingQuantity: product.stockQuantity, sourceType: 'Sale', sourceId: sale._id, unitCostMinor: line.unitCostMinor || 0, responsibleUser: actor._id, reason: `Reversal: ${reason}` }], { session, ordered: true });
      }
    }

    // Reverse customer receivable/payments
    if (!sale.isWalkIn) {
      const customer = await Customer.findById(sale.customer).select('+receivableBalanceMinor').session(session);
      if (customer) {
        if (sale.outstandingMinor > 0) {
          if (customer.receivableBalanceMinor < sale.outstandingMinor) throw new AppError('Customer balance conflict prevents reversal', 409, 'REVERSAL_BALANCE_CONFLICT');
          customer.receivableBalanceMinor -= sale.outstandingMinor;
          await customer.save({ session });
          await CustomerLedger.create([{ customer: customer._id, type: 'adjustment', creditMinor: sale.outstandingMinor, resultingBalanceMinor: customer.receivableBalanceMinor, sale: sale._id, reference: sale.invoiceNumber, notes: `Sale reversal: ${reason}`, recordedBy: actor._id }], { session, ordered: true });
        }
        // Reverse initial payment receipts created by this sale confirmation
        const allocatedReceipts = await CustomerPayment.find({ customer: customer._id, status: 'posted', 'allocations.sale': sale._id, notes: { $regex: '^Initial payment for ' } }).session(session);
        const seen = new Set();
        for (const r of allocatedReceipts) {
          if (seen.has(String(r._id))) continue; seen.add(String(r._id));
          r.status = 'reversed'; r.reversedAt = new Date(); r.reversedBy = actor._id; r.reversalReason = `Sale reversed: ${reason}`;
          await r.save({ session });
          await FinancialLedger.create([{ account: 'customer_collection', direction: 'credit', amountMinor: r.amountMinor, sourceType: 'CustomerPayment', sourceId: r._id, reference: r.receiptNumber, customer: customer._id, occurredAt: new Date(), recordedBy: actor._id, notes: `Reversed receipt on sale reversal` }], { session, ordered: true });
        }
      }
    }

    // Compensating financial ledger
    await FinancialLedger.create([
      { account: 'sales_revenue', direction: 'debit', amountMinor: sale.totalMinor, sourceType: 'Sale', sourceId: sale._id, reference: sale.invoiceNumber, customer: sale.isWalkIn ? undefined : sale.customer, occurredAt: new Date(), recordedBy: actor._id, notes: `Sale reversal: ${reason}` },
      { account: 'cogs', direction: 'credit', amountMinor: sale.costOfGoodsSoldMinor, sourceType: 'Sale', sourceId: sale._id, reference: sale.invoiceNumber, customer: sale.isWalkIn ? undefined : sale.customer, occurredAt: new Date(), recordedBy: actor._id, notes: `Sale reversal: ${reason}` },
      { account: 'inventory_cost', direction: 'debit', amountMinor: sale.costOfGoodsSoldMinor, sourceType: 'Sale', sourceId: sale._id, reference: sale.invoiceNumber, occurredAt: new Date(), recordedBy: actor._id, notes: `Sale reversal: ${reason}` },
      ...(sale.outstandingMinor > 0 ? [{ account: 'customer_receivable', direction: 'credit', amountMinor: sale.outstandingMinor, sourceType: 'Sale', sourceId: sale._id, reference: sale.invoiceNumber, customer: sale.customer, occurredAt: new Date(), recordedBy: actor._id, notes: `Sale reversal: ${reason}` }] : [])
    ], { session, ordered: true });

    sale.status = 'cancelled'; sale.cancelledAt = new Date(); sale.cancelledBy = actor._id; sale.cancellationReason = reason;
    await sale.save({ session });
    return sale;
  });
}

async function list(query) {
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.customer) filter.customer = query.customer;
  if (query.q) {
    const q = String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ invoiceNumber: { $regex: q, $options: 'i' } }, { 'customerSnapshot.name': { $regex: q, $options: 'i' } }, { 'customerSnapshot.phone': { $regex: q, $options: 'i' } }];
  }
  const [items, total] = await Promise.all([
    Sale.find(filter).populate('customer', 'name phone').sort({ saleDate: -1 }).skip(skip).limit(limit),
    Sale.countDocuments(filter)
  ]);
  return pageResult(items, total, page, limit);
}

async function get(id) {
  const sale = await Sale.findById(id).populate('customer', 'name phone address').populate('createdBy confirmedBy cancelledBy', 'name');
  if (!sale) throw new AppError('Sale not found', 404, 'SALE_NOT_FOUND');
  return sale;
}

module.exports = { createDraft, updateDraft, confirm, reverse, list, get, computeTotals, prepareLines, currencyContext };
