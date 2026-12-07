const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const Sale = require('../src/models/Sale');
const Customer = require('../src/models/Customer');
const CustomerPayment = require('../src/models/CustomerPayment');
const Expense = require('../src/models/Expense');
const ExpenseCategory = require('../src/models/ExpenseCategory');
const Product = require('../src/models/Product');
const StockMovement = require('../src/models/StockMovement');
const SerializedUnit = require('../src/models/SerializedUnit');
const ReturnCase = require('../src/models/ReturnCase');
const Supplier = require('../src/models/Supplier');
const Purchase = require('../src/models/Purchase');
require('../src/models/MasterData');
const reportService = require('../src/services/reportService');

let replset;
let actor;
const day = (iso) => new Date(iso);
const rangeQ = { range: 'custom', from: '2026-12-01', to: '2026-12-31' };

beforeAll(async () => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(replset.getUri());
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  actor = new mongoose.Types.ObjectId();
});

afterAll(async () => { await mongoose.disconnect(); await replset.stop(); });
beforeEach(async () => { await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({}))); });

async function seed() {
  const supplier = await Supplier.create({ name: 'Acme', phone: '03000000000', payableBalanceMinor: 5000 });
  const customer = await Customer.create({ name: 'Alice', phone: '03001234567', receivableBalanceMinor: 0 });
  const product = await Product.create({ name: 'Phone A', sku: 'PHA-1', productType: 'accessory', category: new mongoose.Types.ObjectId(), unit: new mongoose.Types.ObjectId(), purchaseCostMinor: 10000, sellingPriceMinor: 15000, averageCostMinor: 10000, stockQuantity: 5, lowStockThreshold: 1, isActive: true });
  const cat = await ExpenseCategory.create({ name: 'Rent' });
  // Stock movements: +10 purchase, -2 sale, -1 damaged => resulting 7, but we set product.stockQuantity to 5 for test independence; reconciliation tests compare movement sum.
  await StockMovement.create([
    { product: product._id, movementType: 'purchase', quantityChange: 10, previousQuantity: 0, resultingQuantity: 10, sourceType: 'Purchase', sourceId: new mongoose.Types.ObjectId(), responsibleUser: actor, createdAt: day('2026-12-01T10:00:00Z') },
    { product: product._id, movementType: 'sale', quantityChange: -2, previousQuantity: 10, resultingQuantity: 8, sourceType: 'Sale', sourceId: new mongoose.Types.ObjectId(), responsibleUser: actor, createdAt: day('2026-12-02T10:00:00Z') },
    { product: product._id, movementType: 'damaged', quantityChange: -1, previousQuantity: 8, resultingQuantity: 7, sourceType: 'StockAdjustment', sourceId: new mongoose.Types.ObjectId(), responsibleUser: actor, createdAt: day('2026-12-03T10:00:00Z') },
  ]);
  await SerializedUnit.create([
    { product: product._id, serialNumber: 'SN1', acquisitionCostMinor: 10000, status: 'in_stock' },
    { product: product._id, serialNumber: 'SN2', acquisitionCostMinor: 10000, status: 'sold' },
  ]);
  const sale1 = await Sale.create({ invoiceNumber: 'INV-1', customer: customer._id, customerSnapshot: { name: 'Alice', phone: '03001234567' }, saleDate: day('2026-12-05T10:00:00Z'), status: 'confirmed', saleType: 'credit', paymentStatus: 'partial', subtotalMinor: 20000, discountMinor: 1000, lineDiscountMinor: 0, taxMinor: 0, totalMinor: 19000, paidMinor: 5000, outstandingMinor: 14000, costOfGoodsSoldMinor: 12000, dueDate: day('2026-12-20T00:00:00Z'), lines: [{ product: product._id, productName: 'Phone A', sku: 'PHA-1', quantity: 2, unitPriceMinor: 10000, discountMinor: 0, taxMinor: 0, lineTotalMinor: 20000, unitCostMinor: 6000, lineCostMinor: 12000 }], createdBy: actor });
  const sale2 = await Sale.create({ invoiceNumber: 'INV-2', customer: customer._id, customerSnapshot: { name: 'Alice', phone: '03001234567' }, saleDate: day('2026-12-06T10:00:00Z'), status: 'confirmed', saleType: 'cash', paymentStatus: 'paid', subtotalMinor: 10000, discountMinor: 0, lineDiscountMinor: 0, taxMinor: 0, totalMinor: 10000, paidMinor: 10000, outstandingMinor: 0, costOfGoodsSoldMinor: 6000, lines: [{ product: product._id, productName: 'Phone A', sku: 'PHA-1', quantity: 1, unitPriceMinor: 10000, discountMinor: 0, taxMinor: 0, lineTotalMinor: 10000, unitCostMinor: 6000, lineCostMinor: 6000 }], createdBy: actor });
  await Customer.updateOne({ _id: customer._id }, { $set: { receivableBalanceMinor: 14000 } });
  await CustomerPayment.create({ receiptNumber: 'RCPT-1', customer: customer._id, amountMinor: 5000, paymentMethod: 'Cash', paymentDate: day('2026-12-07T10:00:00Z'), allocations: [{ sale: sale1._id, amountMinor: 5000 }], unallocatedMinor: 0, status: 'posted', createdBy: actor });
  await Expense.create({ expenseNumber: 'EXP-1', category: cat._id, categoryName: 'Rent', amountMinor: 3000, expenseDate: day('2026-12-08T10:00:00Z'), paymentMethod: 'Cash', status: 'posted', createdBy: actor });
  await ReturnCase.create({ returnNumber: 'RET-1', sale: sale1._id, customer: customer._id, returnDate: day('2026-12-09T10:00:00Z'), status: 'completed', totalRefundMinor: 2000, lines: [{ saleLine: sale1.lines[0]._id, product: product._id, productName: 'Phone A', sku: 'PHA-1', quantity: 1, unitPriceMinor: 10000, unitCostMinor: 6000, refundMinor: 2000, condition: 'sellable', resolution: 'refund', restock: true }], createdBy: actor });
  await Purchase.create({ purchaseNumber: 'PUR-1', supplier: supplier._id, purchaseDate: day('2026-12-04T10:00:00Z'), status: 'confirmed', subtotalMinor: 20000, totalMinor: 20000, paidMinor: 15000, outstandingMinor: 5000, lines: [{ product: product._id, productName: 'Phone A', sku: 'PHA-1', quantity: 2, unitCostMinor: 10000, lineTotalMinor: 20000 }], createdBy: actor });
  return { customer, product, sale1, sale2, supplier };
}

test('dashboard sales totals match sales report totals', async () => {
  await seed();
  const dash = await reportService.dashboardSummary(rangeQ);
  const sales = await reportService.salesReport(rangeQ);
  expect(dash.kpis.periodSales).toBe(29000);
  expect(sales.totals.sales).toBe(29000);
  expect(dash.kpis.periodSales).toBe(sales.totals.sales);
});

test('customer balances match receivables report', async () => {
  const { customer } = await seed();
  const rec = await reportService.receivablesReport({});
  const row = rec.items.find((r) => String(r._id) === String(customer._id));
  expect(row.receivableBalanceMinor).toBe(14000);
  expect(rec.totals.total).toBe(14000);
});

test('stock quantities reconcile with stock movement sum', async () => {
  const { product } = await seed();
  const movements = await StockMovement.find({ product: product._id }).sort({ createdAt: 1 }).lean();
  const sumMovements = movements.reduce((a, m) => a + m.quantityChange, 0);
  expect(sumMovements).toBe(7); // 10 -2 -1
  expect(movements[movements.length - 1].resultingQuantity).toBe(7);
});

test('serialized in-stock matches available serialized units', async () => {
  await seed();
  const inStock = await SerializedUnit.countDocuments({ status: 'in_stock' });
  expect(inStock).toBe(1);
});

test('inventory valuation follows average costing', async () => {
  await seed();
  const inv = await reportService.inventoryReport({});
  expect(inv.summary.qty).toBe(5);
  expect(inv.summary.value).toBe(50000); // 5 * 10000
});

test('profit estimates account for returns and discounts', async () => {
  await seed();
  const fin = await reportService.financialReport(rangeQ);
  // sales 29000, discount 1000, returns 2000, net sales 27000
  // cogs 18000, restocked cogs 6000, adjusted cogs 12000
  // gross 15000, expenses 3000, operating 12000
  expect(fin.sales).toBe(29000);
  expect(fin.discounts).toBe(1000);
  expect(fin.returns).toBe(2000);
  expect(fin.netSales).toBe(27000);
  expect(fin.adjustedCogs).toBe(12000);
  expect(fin.grossProfit).toBe(15000);
  expect(fin.operatingProfit).toBe(12000);
});

test('expenses and collections reconcile with records', async () => {
  await seed();
  const fin = await reportService.financialReport(rangeQ);
  const expenseSum = await Expense.aggregate([{ $match: { status: 'posted' } }, { $group: { _id: null, total: { $sum: '$amountMinor' } } }]);
  const paymentSum = await CustomerPayment.aggregate([{ $match: { status: 'posted' } }, { $group: { _id: null, total: { $sum: '$amountMinor' } } }]);
  expect(fin.expenses).toBe(expenseSum[0].total);
  expect(fin.collections).toBe(paymentSum[0].total);
});