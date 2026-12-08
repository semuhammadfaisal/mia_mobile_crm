const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const MasterData = require('../src/models/MasterData');
const Product = require('../src/models/Product');
const Supplier = require('../src/models/Supplier');
const Purchase = require('../src/models/Purchase');
const SerializedUnit = require('../src/models/SerializedUnit');
const IdentifierRegistry = require('../src/models/IdentifierRegistry');
const StockMovement = require('../src/models/StockMovement');
const StockAdjustment = require('../src/models/StockAdjustment');
const SupplierTransaction = require('../src/models/SupplierTransaction');
const Counter = require('../src/models/Counter');
const productService = require('../src/services/productService');
const purchaseService = require('../src/services/purchaseService');
const stockService = require('../src/services/stockService');
const authorize = require('../src/middleware/authorize');

let replset;
let actor;
let supplierCounter = 0;
async function seed(serialized = false, sku = 'SKU-001') {
  const [category, unit] = await MasterData.create([{ type: 'category', name: `Phones ${sku}`, isActive: true }, { type: 'unit', name: `Piece ${sku}`, code: 'PC', isActive: true }]);
  const product = await productService.create({ name: `Test Product ${sku}`, sku, productType: 'new_phone', category: category._id, unit: unit._id, purchaseCostMinor: 10000, sellingPriceMinor: 15000, lowStockThreshold: 2, isActive: true, isSerialized: serialized }, actor);
  supplierCounter += 1;
  const supplier = await Supplier.create({ name: `Supplier ${sku}`, phone: `0300${String(supplierCounter).padStart(7, '0')}`, isActive: true, createdBy: actor._id });
  return { product, supplier };
}
async function draft(product, supplier, { quantity = 2, identifiers = [], cost = 10000 } = {}) {
  return purchaseService.createDraft({ supplier: supplier._id, purchaseDate: new Date(), supplierInvoiceReference: '', discountMinor: 0, additionalCostMinor: 0, paidMinor: 0, notes: '', lines: [{ product: product._id, quantity, unitCostMinor: cost, identifiers }] }, actor);
}

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(replset.getUri());
  await Promise.all([Product, Supplier, Purchase, SerializedUnit, IdentifierRegistry, StockMovement, StockAdjustment, SupplierTransaction, Counter, MasterData].map((model) => model.syncIndexes()));
  actor = { _id: new mongoose.Types.ObjectId() };
});
afterAll(async () => { await mongoose.disconnect(); await replset.stop(); });
beforeEach(async () => { await Promise.all(Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({}))); });

test('creates products while keeping cost fields confidential', async () => {
  const { product } = await seed(false);
  expect(product.stockQuantity).toBe(0);
  const publicResult = await productService.list({}, false);
  expect(publicResult.items[0].purchaseCostMinor).toBeUndefined();
  expect(publicResult.items[0].averageCostMinor).toBeUndefined();
  const authorizedResult = await productService.list({}, true);
  expect(authorizedResult.items[0].purchaseCostMinor).toBe(10000);
});

test('confirms and reverses a purchase with balanced stock and supplier ledgers', async () => {
  const { product, supplier } = await seed(false);
  const purchase = await draft(product, supplier, { quantity: 3, cost: 12000 });
  expect((await Product.findById(product._id)).stockQuantity).toBe(0);
  await purchaseService.confirm(purchase._id, actor);
  let stored = await Product.findById(product._id).select('+averageCostMinor');
  expect(stored.stockQuantity).toBe(3); expect(stored.averageCostMinor).toBe(12000);
  expect((await Supplier.findById(supplier._id).select('+payableBalanceMinor')).payableBalanceMinor).toBe(36000);
  expect(await StockMovement.countDocuments({ sourceId: purchase._id, movementType: 'purchase' })).toBe(1);
  await expect(purchaseService.confirm(purchase._id, actor)).rejects.toMatchObject({ code: 'PURCHASE_ALREADY_PROCESSED' });
  await purchaseService.reverse(purchase._id, 'Supplier invoice cancelled', actor);
  stored = await Product.findById(product._id).select('+averageCostMinor');
  expect(stored.stockQuantity).toBe(0); expect(stored.averageCostMinor).toBe(0);
  expect((await Supplier.findById(supplier._id).select('+payableBalanceMinor')).payableBalanceMinor).toBe(0);
  expect(await StockMovement.countDocuments({ sourceId: purchase._id })).toBe(2);
});

test('MYR purchase stores the original amount and values inventory in PKR at its saved rate', async () => {
  const { product, supplier } = await seed(false, 'MYR-1');
  const purchase = await purchaseService.createDraft({ currency: 'MYR', myrToPkrRate: 60, supplier: supplier._id, purchaseDate: new Date(), originalDiscountMinor: 0, originalAdditionalCostMinor: 0, originalPaidMinor: 200, lines: [{ product: product._id, quantity: 1, originalUnitCostMinor: 200, identifiers: [] }] }, actor);
  expect(purchase.originalTotalMinor).toBe(200);
  expect(purchase.totalMinor).toBe(12000);
  expect(purchase.currency).toBe('MYR');
  await purchaseService.confirm(purchase._id, actor);
  const stored = await Product.findById(product._id).select('+averageCostMinor');
  expect(stored.averageCostMinor).toBe(12000);
});

test('prevents duplicate identifiers across IMEI and serial fields and rolls back every stock change', async () => {
  const existing = await seed(true, 'SER-1');
  const first = await draft(existing.product, existing.supplier, { quantity: 1, identifiers: [{ imei1: '490154203237518' }] });
  await purchaseService.confirm(first._id, actor);
  const extra = await seed(false, 'NON-2');
  const duplicateProduct = await seed(true, 'SER-2');
  const failing = await purchaseService.createDraft({ supplier: duplicateProduct.supplier._id, purchaseDate: new Date(), discountMinor: 0, additionalCostMinor: 0, paidMinor: 0, lines: [
    { product: extra.product._id, quantity: 5, unitCostMinor: 5000, identifiers: [] },
    { product: duplicateProduct.product._id, quantity: 1, unitCostMinor: 8000, identifiers: [{ serialNumber: '490154203237518' }] }
  ] }, actor);
  await expect(purchaseService.confirm(failing._id, actor)).rejects.toMatchObject({ code: 'DUPLICATE_IDENTIFIER' });
  expect((await Product.findById(extra.product._id)).stockQuantity).toBe(0);
  expect((await Product.findById(duplicateProduct.product._id)).stockQuantity).toBe(0);
  expect((await Purchase.findById(failing._id)).status).toBe('draft');
  expect(await StockMovement.countDocuments({ sourceId: failing._id })).toBe(0);
});

test('concurrent purchase confirmations update stock exactly once', async () => {
  const { product, supplier } = await seed(false, 'CON-1'); const purchase = await draft(product, supplier, { quantity: 4 });
  const results = await Promise.allSettled([purchaseService.confirm(purchase._id, actor), purchaseService.confirm(purchase._id, actor)]);
  expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  expect((await Product.findById(product._id)).stockQuantity).toBe(4);
  expect(await StockMovement.countDocuments({ sourceId: purchase._id, movementType: 'purchase' })).toBe(1);
});

test('authorized adjustments prevent negative stock and reconcile to the movement ledger', async () => {
  const { product } = await seed(false, 'ADJ-1');
  await stockService.adjust({ product: product._id, adjustmentType: 'opening', quantity: 10, unitCostMinor: 9000, reason: 'Approved opening count', identifiers: [], serializedUnitIds: [] }, actor);
  await stockService.adjust({ product: product._id, adjustmentType: 'damaged', quantity: 2, unitCostMinor: 0, reason: 'Screen damage', identifiers: [], serializedUnitIds: [] }, actor);
  await expect(stockService.adjust({ product: product._id, adjustmentType: 'decrease', quantity: 20, unitCostMinor: 0, reason: 'Invalid count', identifiers: [], serializedUnitIds: [] }, actor)).rejects.toMatchObject({ code: 'NEGATIVE_INVENTORY' });
  const stored = await Product.findById(product._id); const movements = await StockMovement.find({ product: product._id });
  expect(stored.stockQuantity).toBe(8);
  expect(movements.reduce((sum, movement) => sum + movement.quantityChange, 0)).toBe(stored.stockQuantity);
});

test('serialized stock reconciles with in-stock unit records', async () => {
  const { product, supplier } = await seed(true, 'REC-1');
  const purchase = await draft(product, supplier, { quantity: 2, identifiers: [{ serialNumber: 'REC-SN-1' }, { serialNumber: 'REC-SN-2' }] });
  await purchaseService.confirm(purchase._id, actor);
  const stored = await Product.findById(product._id);
  expect(await SerializedUnit.countDocuments({ product: product._id, status: 'in_stock' })).toBe(stored.stockQuantity);
  expect(await IdentifierRegistry.countDocuments()).toBe(2);
});

test('backend role restriction blocks inventory approval without permission', () => {
  const next = jest.fn(); authorize('inventory.approve')({ user: { role: { permissions: ['inventory.view'] } } }, {}, next);
  expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
});
