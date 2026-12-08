const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const MasterData = require('../src/models/MasterData');
const Product = require('../src/models/Product');
const Customer = require('../src/models/Customer');
const Sale = require('../src/models/Sale');
const CustomerPayment = require('../src/models/CustomerPayment');
const CustomerLedger = require('../src/models/CustomerLedger');
const StockMovement = require('../src/models/StockMovement');
const SerializedUnit = require('../src/models/SerializedUnit');
const FinancialLedger = require('../src/models/FinancialLedger');
const ReturnCase = require('../src/models/ReturnCase');
const WarrantyCase = require('../src/models/WarrantyCase');
const Counter = require('../src/models/Counter');
const productService = require('../src/services/productService');
const saleService = require('../src/services/saleService');
const customerService = require('../src/services/customerService');
const paymentService = require('../src/services/customerPaymentService');
const returnService = require('../src/services/returnService');
const warrantyService = require('../src/services/warrantyService');
const authorize = require('../src/middleware/authorize');

let replset;
let actor;
let seq = 0;
const actorWith = (perms) => ({ _id: actor._id, role: { permissions: perms } });
const owner = () => actorWith(['sales.view','sales.create','sales.edit','sales.approve','sales.cancel','sales.refund','sales.discount_override','sales.price_override','customers.view','customers.create','customers.edit','customers.manage','payments.reverse','reports.cost_profit','expenses.manage']);

async function seedProduct({ serialized = false, stock = 0, selling = 15000, cost = 10000, name = 'Product' } = {}) {
  seq += 1;
  const [category, unit] = await MasterData.create([{ type: 'category', name: `Cat ${seq}`, isActive: true }, { type: 'unit', name: `Unit ${seq}`, code: `U${seq}`, isActive: true }]);
  const product = await productService.create({ name: `${name} ${seq}`, sku: `SKU-${seq}`, productType: 'new_phone', category: category._id, unit: unit._id, purchaseCostMinor: cost, sellingPriceMinor: selling, lowStockThreshold: 1, isActive: true, isSerialized: serialized }, actor);
  if (stock > 0 && !serialized) {
    await Product.updateOne({ _id: product._id }, { $set: { stockQuantity: stock, averageCostMinor: cost } });
  }
  return Product.findById(product._id).select('+averageCostMinor +purchaseCostMinor');
}

async function seedSerializedProduct({ selling = 50000, cost = 30000 } = {}) {
  const product = await seedProduct({ serialized: true, selling, cost, name: 'Phone' });
  const serialNumber = `SN-${seq}-${Date.now()}-${Math.floor(Math.random()*1000)}`;
  const units = await require('../src/services/transactionService').withTransaction(async (session) =>
    require('../src/services/serializedInventoryService').createUnits({ product: product._id, identifiers: [{ serialNumber }], unitCostMinor: cost, actor: actor._id, sourceType: 'StockAdjustment', sourceId: new mongoose.Types.ObjectId(), session })
  );
  await Product.updateOne({ _id: product._id }, { $inc: { stockQuantity: 1 }, $set: { averageCostMinor: cost } });
  return { product: await Product.findById(product._id).select('+averageCostMinor +purchaseCostMinor'), unit: await SerializedUnit.findById(units[0]._id).select('+acquisitionCostMinor') };
}

async function seedCustomer(name = 'Customer') {
  seq += 1;
  return customerService.create({ name: `${name} ${seq}`, phone: `0300${String(seq).padStart(7,'0')}`, address: 'Addr', notes: '', openingBalanceMinor: 0, isActive: true }, owner());
}

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(replset.getUri());
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  actor = { _id: new mongoose.Types.ObjectId() };
});
afterAll(async () => { await mongoose.disconnect(); await replset.stop(); });
beforeEach(async () => { await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({}))); seq = 0; });

test('cash sale deducts stock, records COGS/revenue, and creates invoice', async () => {
  const product = await seedProduct({ stock: 5, selling: 20000, cost: 12000 });
  const sale = await saleService.createDraft({ isWalkIn: true, saleDate: new Date(), discountMinor: 0, paidMinor: 20000, paymentMethod: 'Cash', lines: [{ product: product._id, quantity: 1, unitPriceMinor: 20000, discountMinor: 0 }] }, owner());
  const confirmed = await saleService.confirm(sale._id, owner());
  expect(confirmed.status).toBe('confirmed');
  expect(confirmed.invoiceNumber).toMatch(/^INV-/);
  expect((await Product.findById(product._id)).stockQuantity).toBe(4);
  expect(await StockMovement.countDocuments({ sourceType: 'Sale', sourceId: sale._id, movementType: 'sale' })).toBe(1);
  const revenue = await FinancialLedger.findOne({ sourceId: sale._id, account: 'sales_revenue' });
  const cogs = await FinancialLedger.findOne({ sourceId: sale._id, account: 'cogs' });
  expect(revenue.amountMinor).toBe(20000);
  expect(cogs.amountMinor).toBe(12000);
});

test('MYR sale keeps its rate snapshot and produces profit in PKR and MYR', async () => {
  const product = await seedProduct({ stock: 1, selling: 18000, cost: 12000 });
  const limitedSeller = actorWith(['sales.create']);
  const sale = await saleService.createDraft({ currency: 'MYR', myrToPkrRate: 60, isWalkIn: true, saleDate: new Date(), originalDiscountMinor: 0, originalPaidMinor: 300, paymentMethod: 'Cash', lines: [{ product: product._id, quantity: 1, originalUnitPriceMinor: 300, originalDiscountMinor: 0 }] }, limitedSeller);
  const confirmed = await saleService.confirm(sale._id, limitedSeller);
  expect(confirmed.originalTotalMinor).toBe(300);
  expect(confirmed.totalMinor).toBe(18000);
  expect(confirmed.myrToPkrRate).toBe(60);
  const profitPkr = confirmed.totalMinor - confirmed.costOfGoodsSoldMinor;
  expect(profitPkr).toBe(6000);
  expect(Math.round(profitPkr / confirmed.myrToPkrRate)).toBe(100);
});

test('partial-payment and credit sales update customer receivable correctly', async () => {
  const product = await seedProduct({ stock: 10, selling: 10000, cost: 7000 });
  const customer = await seedCustomer('Partial');
  const partial = await saleService.createDraft({ customer: customer._id, isWalkIn: false, saleDate: new Date(), discountMinor: 0, paidMinor: 4000, paymentMethod: 'Cash', lines: [{ product: product._id, quantity: 1, unitPriceMinor: 10000, discountMinor: 0 }] }, owner());
  await saleService.confirm(partial._id, owner());
  let c = await Customer.findById(customer._id).select('+receivableBalanceMinor');
  expect(c.receivableBalanceMinor).toBe(6000);
  const sale2 = await saleService.createDraft({ customer: customer._id, isWalkIn: false, saleDate: new Date(), discountMinor: 0, paidMinor: 0, paymentMethod: 'Cash', lines: [{ product: product._id, quantity: 1, unitPriceMinor: 10000, discountMinor: 0 }] }, owner());
  await saleService.confirm(sale2._id, owner());
  c = await Customer.findById(customer._id).select('+receivableBalanceMinor');
  expect(c.receivableBalanceMinor).toBe(16000);
  const confirmed2 = await Sale.findById(sale2._id);
  expect(confirmed2.paymentStatus).toBe('unpaid');
  expect(confirmed2.outstandingMinor).toBe(10000);
});

test('serialized mobile sale marks unit sold and prevents double-selling', async () => {
  const { product, unit } = await seedSerializedProduct({ selling: 50000, cost: 30000 });
  const customer = await seedCustomer('Serial');
  const sale = await saleService.createDraft({ customer: customer._id, isWalkIn: false, paidMinor: 50000, paymentMethod: 'Cash', discountMinor: 0, lines: [{ product: product._id, quantity: 1, unitPriceMinor: 50000, discountMinor: 0, serializedUnit: unit._id }] }, owner());
  await saleService.confirm(sale._id, owner());
  const soldUnit = await SerializedUnit.findById(unit._id);
  expect(soldUnit.status).toBe('sold');
  expect(String(soldUnit.sale)).toBe(String(sale._id));
  await expect(saleService.createDraft({ customer: customer._id, isWalkIn: false, paidMinor: 50000, paymentMethod: 'Cash', discountMinor: 0, lines: [{ product: product._id, quantity: 1, unitPriceMinor: 50000, discountMinor: 0, serializedUnit: unit._id }] }, owner())).rejects.toMatchObject({ code: 'SERIALIZED_UNIT_UNAVAILABLE' });
});

test('multiple-item invoice supports serialized and non-serialized lines', async () => {
  const accessory = await seedProduct({ stock: 5, selling: 2000, cost: 1000, name: 'Case' });
  const { product: phone, unit } = await seedSerializedProduct({ selling: 40000, cost: 25000 });
  const customer = await seedCustomer('Multi');
  const sale = await saleService.createDraft({ customer: customer._id, isWalkIn: false, paidMinor: 42000, paymentMethod: 'Cash', discountMinor: 0, lines: [
    { product: phone._id, quantity: 1, unitPriceMinor: 40000, discountMinor: 0, serializedUnit: unit._id },
    { product: accessory._id, quantity: 1, unitPriceMinor: 2000, discountMinor: 0 }
  ] }, owner());
  const confirmed = await saleService.confirm(sale._id, owner());
  expect(confirmed.lines).toHaveLength(2);
  expect((await Product.findById(phone._id)).stockQuantity).toBe(0);
  expect((await Product.findById(accessory._id)).stockQuantity).toBe(4);
  expect(confirmed.totalMinor).toBe(42000);
});

test('customer payment allocation prevents over-allocation and updates balances', async () => {
  const product = await seedProduct({ stock: 5, selling: 10000, cost: 6000 });
  const customer = await seedCustomer('Alloc');
  const sale = await saleService.createDraft({ customer: customer._id, isWalkIn: false, paidMinor: 0, paymentMethod: 'Cash', discountMinor: 0, lines: [{ product: product._id, quantity: 1, unitPriceMinor: 10000, discountMinor: 0 }] }, owner());
  await saleService.confirm(sale._id, owner());
  await expect(paymentService.create({ customer: customer._id, amountMinor: 5000, paymentMethod: 'Cash', allocations: [{ sale: sale._id, amountMinor: 6000 }] }, owner())).rejects.toMatchObject({ code: 'OVER_ALLOCATION' });
  await paymentService.create({ customer: customer._id, amountMinor: 4000, paymentMethod: 'Cash', allocations: [{ sale: sale._id, amountMinor: 4000 }] }, owner());
  const updatedSale = await Sale.findById(sale._id);
  expect(updatedSale.outstandingMinor).toBe(6000);
  expect(updatedSale.paidMinor).toBe(4000);
  const cust = await Customer.findById(customer._id).select('+receivableBalanceMinor');
  expect(cust.receivableBalanceMinor).toBe(6000);
});

test('concurrent sales and duplicate confirmation are prevented', async () => {
  const product = await seedProduct({ stock: 1, selling: 10000, cost: 7000 });
  const customer = await seedCustomer('Race');
  const sale1 = await saleService.createDraft({ customer: customer._id, isWalkIn: false, paidMinor: 10000, paymentMethod: 'Cash', discountMinor: 0, lines: [{ product: product._id, quantity: 1, unitPriceMinor: 10000, discountMinor: 0 }] }, owner());
  const sale2 = await saleService.createDraft({ customer: customer._id, isWalkIn: false, paidMinor: 10000, paymentMethod: 'Cash', discountMinor: 0, lines: [{ product: product._id, quantity: 1, unitPriceMinor: 10000, discountMinor: 0 }] }, owner());
  const results = await Promise.allSettled([saleService.confirm(sale1._id, owner()), saleService.confirm(sale2._id, owner())]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  expect((await Product.findById(product._id)).stockQuantity).toBe(0);
  const fulfilledSale = results[0].status === 'fulfilled' ? sale1 : sale2;
  const rejectedSale = results[0].status === 'fulfilled' ? sale2 : sale1;
  await expect(saleService.confirm(fulfilledSale._id, owner())).rejects.toMatchObject({ code: 'SALE_ALREADY_PROCESSED' });
  await expect(saleService.confirm(rejectedSale._id, owner())).rejects.toBeTruthy();
});

test('full and partial returns update stock, sale status, and financials', async () => {
  const product = await seedProduct({ stock: 5, selling: 10000, cost: 6000 });
  const customer = await seedCustomer('Return');
  const sale = await saleService.createDraft({ customer: customer._id, isWalkIn: false, paidMinor: 20000, paymentMethod: 'Cash', discountMinor: 0, lines: [{ product: product._id, quantity: 2, unitPriceMinor: 10000, discountMinor: 0 }] }, owner());
  await saleService.confirm(sale._id, owner());
  const confirmed = await Sale.findById(sale._id);
  const lineId = confirmed.lines[0]._id;
  await returnService.create({ sale: sale._id, reason: 'Defect', refundMethod: 'Cash', lines: [{ saleLine: lineId, quantity: 1, condition: 'sellable', resolution: 'refund', refundMinor: 10000 }] }, owner());
  let updatedSale = await Sale.findById(sale._id);
  expect(updatedSale.status).toBe('partially_returned');
  expect((await Product.findById(product._id)).stockQuantity).toBe(4);
  await returnService.create({ sale: sale._id, reason: 'Remaining', refundMethod: 'Cash', lines: [{ saleLine: lineId, quantity: 1, condition: 'damaged', resolution: 'refund', refundMinor: 10000 }] }, owner());
  updatedSale = await Sale.findById(sale._id);
  expect(updatedSale.status).toBe('returned');
  expect((await Product.findById(product._id)).stockQuantity).toBe(4); // damaged not restocked
});

test('warranty replacement deducts replacement stock and tracks case', async () => {
  const { product, unit } = await seedSerializedProduct({ selling: 40000, cost: 25000 });
  const replacement = await seedProduct({ stock: 2, selling: 40000, cost: 24000, name: 'Replacement' });
  const customer = await seedCustomer('Warranty');
  const sale = await saleService.createDraft({ customer: customer._id, isWalkIn: false, paidMinor: 40000, paymentMethod: 'Cash', discountMinor: 0, lines: [{ product: product._id, quantity: 1, unitPriceMinor: 40000, discountMinor: 0, serializedUnit: unit._id }] }, owner());
  await saleService.confirm(sale._id, owner());
  const confirmed = await Sale.findById(sale._id);
  const warranty = await warrantyService.create({ sale: sale._id, saleLine: confirmed.lines[0]._id, serializedUnit: unit._id, issueDescription: 'Speaker fault' }, owner());
  await warrantyService.update(warranty._id, { status: 'replaced', resolution: 'replacement', replacementProduct: replacement._id, resolutionNotes: 'Replaced with new unit' }, owner());
  expect((await Product.findById(replacement._id)).stockQuantity).toBe(1);
  const wc = await WarrantyCase.findById(warranty._id);
  expect(wc.status).toBe('replaced');
});

test('transaction rollback preserves state on sale confirmation failure', async () => {
  const product = await seedProduct({ stock: 1, selling: 10000, cost: 6000 });
  const customer = await seedCustomer('Rollback');
  const sale = await saleService.createDraft({ customer: customer._id, isWalkIn: false, paidMinor: 10000, paymentMethod: 'Cash', discountMinor: 0, lines: [{ product: product._id, quantity: 1, unitPriceMinor: 10000, discountMinor: 0 }] }, owner());
  // Force failure by making stock unavailable before confirm
  await Product.updateOne({ _id: product._id }, { $set: { stockQuantity: 0 } });
  await expect(saleService.confirm(sale._id, owner())).rejects.toBeTruthy();
  const storedSale = await Sale.findById(sale._id);
  expect(storedSale.status).toBe('draft');
  expect(await StockMovement.countDocuments({ sourceId: sale._id })).toBe(0);
  expect(await FinancialLedger.countDocuments({ sourceId: sale._id })).toBe(0);
});

test('unauthorized financial actions are blocked', () => {
  const next = jest.fn();
  authorize('sales.refund')({ user: { role: { permissions: ['sales.view'] } } }, {}, next);
  expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  const next2 = jest.fn();
  authorize('payments.reverse')({ user: { role: { permissions: ['customers.view'] } } }, {}, next2);
  expect(next2.mock.calls[0][0]).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
});

test('financial and stock reconciliation remains consistent', async () => {
  const product = await seedProduct({ stock: 10, selling: 10000, cost: 6000 });
  const customer = await seedCustomer('Recon');
  const sale = await saleService.createDraft({ customer: customer._id, isWalkIn: false, paidMinor: 5000, paymentMethod: 'Cash', discountMinor: 0, lines: [{ product: product._id, quantity: 2, unitPriceMinor: 10000, discountMinor: 0 }] }, owner());
  await saleService.confirm(sale._id, owner());
  await paymentService.create({ customer: customer._id, amountMinor: 5000, paymentMethod: 'Cash', allocations: [{ sale: sale._id, amountMinor: 5000 }] }, owner());
  const storedProduct = await Product.findById(product._id);
  const movements = await StockMovement.find({ product: product._id });
  expect(storedProduct.stockQuantity).toBe(8);
  expect(movements.reduce((s, m) => s + m.quantityChange, 0)).toBe(-2);
  const cust = await Customer.findById(customer._id).select('+receivableBalanceMinor');
  expect(cust.receivableBalanceMinor).toBe(10000);
  const updatedSale = await Sale.findById(sale._id);
  expect(updatedSale.paidMinor).toBe(10000);
  expect(updatedSale.outstandingMinor).toBe(10000);
});
