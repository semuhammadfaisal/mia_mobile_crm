require('dotenv').config();

const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const { env, validateEnv } = require('../src/config/env');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const { seedDefaultRoles } = require('../src/services/roleService');
const { FEATURES } = require('../src/config/operations');

const User = require('../src/models/User');
const Role = require('../src/models/Role');
const Settings = require('../src/models/Settings');
const MasterData = require('../src/models/MasterData');
const Product = require('../src/models/Product');
const Supplier = require('../src/models/Supplier');
const Purchase = require('../src/models/Purchase');
const SerializedUnit = require('../src/models/SerializedUnit');
const IdentifierRegistry = require('../src/models/IdentifierRegistry');
const StockMovement = require('../src/models/StockMovement');
const StockAdjustment = require('../src/models/StockAdjustment');
const SupplierTransaction = require('../src/models/SupplierTransaction');
const Customer = require('../src/models/Customer');
const CustomerLedger = require('../src/models/CustomerLedger');
const CustomerPayment = require('../src/models/CustomerPayment');
const Sale = require('../src/models/Sale');
const ExpenseCategory = require('../src/models/ExpenseCategory');
const Expense = require('../src/models/Expense');
const FinancialLedger = require('../src/models/FinancialLedger');
const ReturnCase = require('../src/models/ReturnCase');
const WarrantyCase = require('../src/models/WarrantyCase');
const OperationsRecord = require('../src/models/OperationsRecord');
const AuditLog = require('../src/models/AuditLog');

const SEED = 'DEMO-SEED';
const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const daysAgo = (days, hour = 12) => {
  const value = new Date(now.getTime() - days * DAY);
  value.setHours(hour, 0, 0, 0);
  return value;
};
const daysFromNow = (days, hour = 12) => {
  const value = new Date(now.getTime() + days * DAY);
  value.setHours(hour, 0, 0, 0);
  return value;
};
const minor = (rupees) => Math.round(rupees * 100);

async function upsert(Model, filter, data) {
  return Model.findOneAndUpdate(
    filter,
    { $set: data },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
}

async function seedUsers() {
  await seedDefaultRoles();
  const roles = Object.fromEntries((await Role.find()).map((role) => [role.key, role]));
  const password = process.env.SEED_TEST_PASSWORD || 'Test@12345';
  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  const definitions = [
    ['Demo Owner', 'owner@example.com', 'owner'],
    ['Ayesha Khan', 'manager@example.com', 'manager'],
    ['Hamza Ali', 'cashier@example.com', 'cashier'],
    ['Sara Ahmed', 'inventory@example.com', 'inventory']
  ];
  const users = {};
  for (const [name, email, roleKey] of definitions) {
    let user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      user = await User.create({ name, email, role: roles[roleKey]._id, passwordHash, isActive: true });
    } else if (email !== 'owner@example.com') {
      user.name = name;
      user.role = roles[roleKey]._id;
      user.isActive = true;
      user.passwordHash = passwordHash;
      await user.save();
    }
    users[roleKey] = user;
  }
  return { users, password };
}

async function seedMasterData(actor) {
  const rows = [
    ['category', 'Smartphones', 'PHONE'], ['category', 'Accessories', 'ACC'],
    ['brand', 'Apple', 'APPLE'], ['brand', 'Samsung', 'SAMSUNG'], ['brand', 'Xiaomi', 'XIAOMI'], ['brand', 'Anker', 'ANKER'], ['brand', 'Baseus', 'BASEUS'],
    ['model', 'iPhone 15', 'IP15'], ['model', 'iPhone 13', 'IP13'], ['model', 'Galaxy S24', 'S24'], ['model', 'Redmi Note 13', 'RN13'],
    ['variant', 'Standard', 'STD'], ['variant', 'Pro', 'PRO'],
    ['condition', 'Brand New', 'NEW'], ['condition', 'Like New', 'LIKE-NEW'], ['condition', 'Good', 'GOOD'],
    ['storage', '128 GB', '128GB'], ['storage', '256 GB', '256GB'],
    ['color', 'Black', 'BLACK'], ['color', 'Blue', 'BLUE'], ['color', 'Natural Titanium', 'TITANIUM'], ['color', 'White', 'WHITE'],
    ['unit', 'Piece', 'PCS']
  ];
  const result = {};
  for (const [type, name, code] of rows) {
    const record = await upsert(MasterData, { type, name }, { type, name, code, isActive: true, description: `${SEED} test master data`, createdBy: actor._id, updatedBy: actor._id });
    result[`${type}:${name}`] = record;
  }
  return result;
}

async function seedSuppliers(actor) {
  const rows = [
    ['Pak Mobile Distributors', 'Bilal Siddiqui', '0300-5550101', 'sales@pakmobile.test', 'Hall Road, Lahore', 125000],
    ['TechLink Wholesale', 'Hira Salman', '0300-5550102', 'orders@techlink.test', 'Saddar, Karachi', 0],
    ['Smart Accessories Hub', 'Usman Raza', '0300-5550103', 'hello@smartaccessories.test', 'Blue Area, Islamabad', 45000],
    ['City Devices Trading', 'Noman Iqbal', '0300-5550104', 'trade@citydevices.test', 'Bank Road, Rawalpindi', 0]
  ];
  const result = [];
  for (const [name, contactPerson, phone, email, address, opening] of rows) {
    await upsert(Supplier, { phone }, {
      name, contactPerson, phone, email, address, openingBalanceMinor: minor(opening), payableBalanceMinor: minor(opening),
      notes: `${SEED} supplier used for purchasing and payable testing`, isActive: true, createdBy: actor._id, updatedBy: actor._id
    });
    result.push(await Supplier.findOne({ phone }).select('+openingBalanceMinor +payableBalanceMinor'));
  }
  return result;
}

async function seedProducts(master, actor) {
  const get = (type, name) => master[`${type}:${name}`]._id;
  const common = { unit: get('unit', 'Piece'), createdBy: actor._id, updatedBy: actor._id, isActive: true };
  const rows = [
    ['Apple iPhone 15 128GB', 'DEMO-IP15-128-BLK', 'new_phone', 'Smartphones', 'Apple', 'iPhone 15', 'Standard', 'Brand New', '128 GB', 'Black', 245000, 284999, 4, 2, true],
    ['Apple iPhone 15 Pro 256GB', 'DEMO-IP15P-256-TI', 'new_phone', 'Smartphones', 'Apple', 'iPhone 15', 'Pro', 'Brand New', '256 GB', 'Natural Titanium', 335000, 389999, 2, 2, true],
    ['Samsung Galaxy S24 256GB', 'DEMO-S24-256-BLK', 'new_phone', 'Smartphones', 'Samsung', 'Galaxy S24', 'Standard', 'Brand New', '256 GB', 'Black', 220000, 259999, 3, 2, true],
    ['Xiaomi Redmi Note 13 128GB', 'DEMO-RN13-128-BLU', 'new_phone', 'Smartphones', 'Xiaomi', 'Redmi Note 13', 'Standard', 'Brand New', '128 GB', 'Blue', 48500, 57999, 6, 4, true],
    ['Used Apple iPhone 13 128GB', 'DEMO-UIP13-128-BLU', 'used_phone', 'Smartphones', 'Apple', 'iPhone 13', 'Standard', 'Good', '128 GB', 'Blue', 118000, 139999, 2, 1, true],
    ['Anker 20W USB-C Charger', 'DEMO-ANK-20W', 'accessory', 'Accessories', 'Anker', null, null, 'Brand New', null, 'White', 3600, 4999, 22, 8, false],
    ['Baseus USB-C Cable 1m', 'DEMO-BAS-CABLE-1M', 'accessory', 'Accessories', 'Baseus', null, null, 'Brand New', null, 'Black', 850, 1499, 35, 10, false],
    ['Samsung Galaxy Buds FE', 'DEMO-BUDS-FE', 'accessory', 'Accessories', 'Samsung', null, null, 'Brand New', null, 'Black', 14500, 18999, 14, 5, false],
    ['Premium Silicone Phone Case', 'DEMO-CASE-SIL', 'accessory', 'Accessories', 'Baseus', null, null, 'Brand New', null, 'Black', 450, 1199, 40, 12, false],
    ['Tempered Glass Protector', 'DEMO-GLASS', 'accessory', 'Accessories', null, null, null, 'Brand New', null, null, 180, 599, 50, 15, false],
    ['Anker 10000mAh Power Bank', 'DEMO-ANK-PB10K', 'accessory', 'Accessories', 'Anker', null, null, 'Brand New', null, 'Black', 6800, 9499, 12, 5, false],
    ['Clearance Lightning Cable', 'DEMO-CLEAR-LIGHT', 'accessory', 'Accessories', 'Baseus', null, null, 'Brand New', null, 'White', 700, 999, 1, 5, false]
  ];
  const result = {};
  for (const row of rows) {
    const [name, sku, productType, category, brand, model, variant, condition, storage, color, cost, price, stock, low, isSerialized] = row;
    await upsert(Product, { sku }, {
      ...common, name, sku, productType, category: get('category', category), brand: brand ? get('brand', brand) : null,
      model: model ? get('model', model) : null, variant: variant ? get('variant', variant) : null,
      condition: get('condition', condition), storage: storage ? get('storage', storage) : null, color: color ? get('color', color) : null,
      purchaseCostMinor: minor(cost), averageCostMinor: minor(cost), sellingPriceMinor: minor(price), stockQuantity: stock,
      lowStockThreshold: low, isSerialized, description: `${SEED} realistic catalog item for UI and workflow testing`
    });
    result[sku] = await Product.findOne({ sku }).select('+purchaseCostMinor +averageCostMinor');
  }
  return result;
}

function purchaseLine(product, quantity, cost) {
  return { product: product._id, productName: product.name, sku: product.sku, quantity, unitCostMinor: minor(cost), lineTotalMinor: minor(cost * quantity), identifiers: [] };
}

async function seedPurchases(products, suppliers, actor) {
  const definitions = [
    ['DEMO-PO-0001', 75, 0, 'confirmed', suppliers[0], 'PMD-24091', [[products['DEMO-IP15-128-BLK'], 6, 245000], [products['DEMO-IP15P-256-TI'], 3, 335000]]],
    ['DEMO-PO-0002', 58, 350000, 'confirmed', suppliers[1], 'TL-88214', [[products['DEMO-S24-256-BLK'], 5, 220000], [products['DEMO-RN13-128-BLU'], 10, 48500]]],
    ['DEMO-PO-0003', 42, 125000, 'confirmed', suppliers[2], 'SAH-55102', [[products['DEMO-ANK-20W'], 30, 3600], [products['DEMO-BAS-CABLE-1M'], 50, 850], [products['DEMO-CASE-SIL'], 60, 450], [products['DEMO-GLASS'], 80, 180]]],
    ['DEMO-PO-0004', 25, 700000, 'confirmed', suppliers[3], 'CDT-11904', [[products['DEMO-UIP13-128-BLU'], 4, 118000], [products['DEMO-BUDS-FE'], 20, 14500], [products['DEMO-ANK-PB10K'], 18, 6800]]],
    ['DEMO-PO-0005', 2, 0, 'draft', suppliers[0], 'PMD-DRAFT-01', [[products['DEMO-IP15-128-BLK'], 2, 242000], [products['DEMO-S24-256-BLK'], 2, 218000]]],
    ['DEMO-PO-0006', 90, 0, 'cancelled', suppliers[1], 'TL-CANCEL-01', [[products['DEMO-RN13-128-BLU'], 5, 47500]]]
  ];
  const result = [];
  for (const [number, age, paid, status, supplier, invoice, lineDefs] of definitions) {
    const lines = lineDefs.map(([product, qty, cost]) => purchaseLine(product, qty, cost));
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);
    const paidMinor = Math.min(minor(paid), subtotal);
    result.push(await upsert(Purchase, { purchaseNumber: number }, {
      purchaseNumber: number, supplier: supplier._id, supplierInvoiceReference: invoice, purchaseDate: daysAgo(age), lines,
      subtotalMinor: subtotal, discountMinor: 0, additionalCostMinor: 0, totalMinor: subtotal,
      paidMinor, outstandingMinor: status === 'confirmed' ? subtotal - paidMinor : 0, status,
      notes: `${SEED} ${status} purchase`, confirmedAt: status === 'confirmed' ? daysAgo(age) : null,
      confirmedBy: status === 'confirmed' ? actor._id : null, cancelledAt: status === 'cancelled' ? daysAgo(age - 1) : null,
      cancelledBy: status === 'cancelled' ? actor._id : null, cancellationReason: status === 'cancelled' ? 'Supplier could not fulfill stock' : '',
      createdBy: actor._id, updatedBy: actor._id
    }));
  }
  return result;
}

async function seedSerializedUnits(products, purchases, suppliers, actor) {
  const definitions = [
    ['DEMO-IP15-128-BLK', 0, 0, '352099001000001', 'sold'], ['DEMO-IP15-128-BLK', 0, 0, '352099001000002', 'in_stock'],
    ['DEMO-IP15-128-BLK', 0, 0, '352099001000003', 'in_stock'], ['DEMO-IP15-128-BLK', 0, 0, '352099001000004', 'in_stock'],
    ['DEMO-IP15P-256-TI', 0, 0, '352099001000005', 'sold'], ['DEMO-IP15P-256-TI', 0, 0, '352099001000006', 'in_stock'],
    ['DEMO-S24-256-BLK', 1, 1, '356781001000001', 'sold'], ['DEMO-S24-256-BLK', 1, 1, '356781001000002', 'in_stock'],
    ['DEMO-S24-256-BLK', 1, 1, '356781001000003', 'in_stock'], ['DEMO-RN13-128-BLU', 1, 1, '860112001000001', 'sold'],
    ['DEMO-RN13-128-BLU', 1, 1, '860112001000002', 'in_stock'], ['DEMO-RN13-128-BLU', 1, 1, '860112001000003', 'in_stock'],
    ['DEMO-UIP13-128-BLU', 3, 3, '353918001000001', 'sold'], ['DEMO-UIP13-128-BLU', 3, 3, '353918001000002', 'in_stock']
  ];
  const result = {};
  for (const [sku, purchaseIndex, supplierIndex, imei1, status] of definitions) {
    const product = products[sku];
    const unit = await upsert(SerializedUnit, { imei1 }, {
      product: product._id, imei1, imei2: `${imei1.slice(0, -1)}${(Number(imei1.at(-1)) + 5) % 10}`,
      serialNumber: `SN-${imei1}`, supplier: suppliers[supplierIndex]._id, purchase: purchases[purchaseIndex]._id,
      acquisitionCostMinor: product.averageCostMinor || product.purchaseCostMinor || 0, status,
      history: [{ status: 'in_stock', at: purchases[purchaseIndex].purchaseDate, actor: actor._id, reason: `${SEED} purchase receipt`, sourceType: 'Purchase', sourceId: purchases[purchaseIndex]._id }]
    });
    result[imei1] = unit;
    for (const [value, kind] of [[unit.imei1, 'imei'], [unit.imei2, 'imei'], [unit.serialNumber, 'serial']]) {
      await upsert(IdentifierRegistry, { value }, { value, kind, serializedUnit: unit._id });
    }
  }
  return result;
}

async function seedCustomers(actor) {
  const rows = [
    ['Walk-in Customer', '', '', true, 0], ['Ali Raza', '0301-7001001', 'Gulberg, Lahore', false, 4986],
    ['Fatima Noor', '0301-7001002', 'DHA Phase 5, Lahore', false, 0], ['Ahmed Hassan', '0301-7001003', 'Johar Town, Lahore', false, 25594],
    ['Zainab Malik', '0301-7001004', 'Model Town, Lahore', false, 44999], ['Usman Tariq', '0301-7001005', 'Wapda Town, Lahore', false, 0],
    ['Hira Iqbal', '0301-7001006', 'Bahria Town, Lahore', false, 8495], ['Bilal Mahmood', '0301-7001007', 'Cantt, Lahore', false, 0]
  ];
  const result = [];
  for (const [name, phone, address, isWalkIn, balance] of rows) {
    const filter = isWalkIn ? { isWalkIn: true } : { phone };
    result.push(await upsert(Customer, filter, {
      name, phone, address, isWalkIn, openingBalanceMinor: 0, receivableBalanceMinor: minor(balance),
      notes: `${SEED} customer for sales and receivables testing`, isActive: true, createdBy: actor._id, updatedBy: actor._id
    }));
  }
  return result;
}

function saleLine(product, quantity, price, discount = 0, serializedUnit = null) {
  const total = price * quantity - discount;
  return {
    product: product._id, productName: product.name, sku: product.sku, isSerialized: product.isSerialized,
    serializedUnit: serializedUnit?._id || null, imei1: serializedUnit?.imei1 || '', imei2: serializedUnit?.imei2 || '', serialNumber: serializedUnit?.serialNumber || '',
    quantity, unitPriceMinor: minor(price), discountMinor: minor(discount), taxMinor: 0, lineTotalMinor: minor(total),
    unitCostMinor: product.purchaseCostMinor || product.averageCostMinor || 0,
    lineCostMinor: (product.purchaseCostMinor || product.averageCostMinor || 0) * quantity, returnedQuantity: 0
  };
}

async function seedSales(products, units, customers, users) {
  const definitions = [
    ['DEMO-INV-0001', 70, customers[1], 'paid', 'Cash', 284999, [[products['DEMO-IP15-128-BLK'], 1, 284999, 0, units['352099001000001']]]],
    ['DEMO-INV-0002', 55, customers[2], 'paid', 'Card', 264997, [[products['DEMO-S24-256-BLK'], 1, 259999, 0, units['356781001000001']], [products['DEMO-ANK-20W'], 1, 4999, 0, null]]],
    ['DEMO-INV-0003', 40, customers[3], 'partial', 'Bank Transfer', 55000, [[products['DEMO-RN13-128-BLU'], 1, 57999, 0, units['860112001000001']], [products['DEMO-BUDS-FE'], 1, 18999, 0, null], [products['DEMO-CASE-SIL'], 2, 1199, 0, null], [products['DEMO-GLASS'], 2, 599, 0, null]]],
    ['DEMO-INV-0004', 28, customers[4], 'partial', 'Cash', 80000, [[products['DEMO-UIP13-128-BLU'], 1, 139999, 15000, units['353918001000001']]]],
    ['DEMO-INV-0005', 20, customers[0], 'paid', 'Cash', 14392, [[products['DEMO-BAS-CABLE-1M'], 4, 1499, 0, null], [products['DEMO-CASE-SIL'], 4, 1199, 0, null], [products['DEMO-GLASS'], 6, 599, 0, null]]],
    ['DEMO-INV-0006', 14, customers[5], 'paid', 'Card', 389999, [[products['DEMO-IP15P-256-TI'], 1, 389999, 0, units['352099001000005']]]],
    ['DEMO-INV-0007', 10, customers[6], 'partial', 'Bank Transfer', 15000, [[products['DEMO-ANK-PB10K'], 2, 9499, 0, null], [products['DEMO-BAS-CABLE-1M'], 3, 1499, 0, null]]],
    ['DEMO-INV-0008', 7, customers[7], 'paid', 'Cash', 29994, [[products['DEMO-ANK-20W'], 3, 4999, 0, null], [products['DEMO-BUDS-FE'], 1, 18999, 0, null]]],
    ['DEMO-INV-0009', 3, customers[1], 'partial', 'Cash', 10000, [[products['DEMO-CASE-SIL'], 5, 1199, 0, null], [products['DEMO-GLASS'], 5, 599, 0, null], [products['DEMO-BAS-CABLE-1M'], 4, 1499, 0, null]]],
    ['DEMO-INV-0010', 1, customers[0], 'paid', 'Cash', 13491, [[products['DEMO-BAS-CABLE-1M'], 5, 1499, 0, null], [products['DEMO-GLASS'], 10, 599, 0, null]]]
  ];
  const result = [];
  for (const [invoiceNumber, age, customer, paymentStatus, method, paidRupees, lineDefs] of definitions) {
    const lines = lineDefs.map(([product, qty, price, discount, unit]) => saleLine(product, qty, price, discount, unit));
    const subtotalMinor = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);
    const paidMinor = Math.min(minor(paidRupees), subtotalMinor);
    const outstandingMinor = subtotalMinor - paidMinor;
    const isWalkIn = customer.isWalkIn;
    const sale = await upsert(Sale, { invoiceNumber }, {
      invoiceNumber, customer: isWalkIn ? null : customer._id, isWalkIn,
      customerSnapshot: { name: customer.name, phone: customer.phone, address: customer.address }, saleDate: daysAgo(age), dueDate: outstandingMinor ? daysAgo(age - 30) : null,
      lines, subtotalMinor, discountMinor: 0, taxMinor: 0, totalMinor: subtotalMinor,
      costOfGoodsSoldMinor: lines.reduce((sum, line) => sum + line.lineCostMinor, 0), paidMinor, outstandingMinor,
      paymentStatus: outstandingMinor === 0 ? 'paid' : paymentStatus, paymentMethod: method, status: 'confirmed',
      notes: `${SEED} confirmed sale`, confirmedAt: daysAgo(age), confirmedBy: users.cashier._id, createdBy: users.cashier._id, updatedBy: users.cashier._id
    });
    result.push(sale);
  }
  for (const sale of result) {
    for (const line of sale.lines.filter((item) => item.serializedUnit)) {
      await SerializedUnit.updateOne({ _id: line.serializedUnit }, { $set: { status: 'sold', sale: sale._id, customer: sale.customer || null } });
    }
  }
  return result;
}

async function seedPaymentsAndLedgers(customers, sales, users) {
  const payments = [];
  const defs = [
    ['DEMO-RCP-0001', customers[1], sales[8], 10000, 'Cash', 2],
    ['DEMO-RCP-0002', customers[3], sales[2], 25000, 'Bank Transfer', 15],
    ['DEMO-RCP-0003', customers[4], sales[3], 30000, 'Cash', 18],
    ['DEMO-RCP-0004', customers[6], sales[6], 10000, 'Card', 4]
  ];
  for (const [receiptNumber, customer, sale, amount, paymentMethod, age] of defs) {
    payments.push(await upsert(CustomerPayment, { receiptNumber }, {
      receiptNumber, customer: customer._id, amountMinor: minor(amount), paymentMethod, paymentDate: daysAgo(age),
      allocations: [{ sale: sale._id, amountMinor: minor(amount) }], unallocatedMinor: 0,
      notes: `${SEED} customer collection`, status: 'posted', createdBy: users.cashier._id
    }));
  }
  await CustomerLedger.deleteMany({ reference: { $regex: `^${SEED}` } });
  const ledgerRows = [];
  for (const sale of sales.filter((item) => item.customer && item.outstandingMinor > 0)) {
    const laterCollections = payments.filter((payment) => payment.allocations.some((allocation) => String(allocation.sale) === String(sale._id))).reduce((sum, payment) => sum + payment.amountMinor, 0);
    const originalCredit = sale.outstandingMinor + laterCollections;
    ledgerRows.push({ customer: sale.customer, type: 'sale', debitMinor: originalCredit, creditMinor: 0, resultingBalanceMinor: originalCredit, sale: sale._id, reference: `${SEED}-${sale.invoiceNumber}`, notes: 'Credit sale', recordedBy: users.cashier._id, createdAt: sale.saleDate });
  }
  for (const payment of payments) {
    const sale = sales.find((item) => payment.allocations.some((allocation) => String(allocation.sale) === String(item._id)));
    ledgerRows.push({ customer: payment.customer, type: 'payment', debitMinor: 0, creditMinor: payment.amountMinor, resultingBalanceMinor: sale?.outstandingMinor || 0, payment: payment._id, reference: `${SEED}-${payment.receiptNumber}`, notes: 'Customer payment', recordedBy: users.cashier._id, createdAt: payment.paymentDate });
  }
  if (ledgerRows.length) await CustomerLedger.insertMany(ledgerRows);
  return payments;
}

async function seedExpenses(actor) {
  const categoryDefs = [['Rent', 'Monthly shop and warehouse rent'], ['Utilities', 'Electricity, internet and phone'], ['Salaries', 'Staff salaries and allowances'], ['Marketing', 'Advertising and promotions'], ['Courier', 'Delivery and logistics'], ['Repairs & Maintenance', 'Shop and equipment maintenance']];
  const categories = {};
  for (const [name, description] of categoryDefs) categories[name] = await upsert(ExpenseCategory, { name }, { name, description: `${description} (${SEED})`, isActive: true, createdBy: actor._id });
  const defs = [
    ['Rent', 180000, 62, 'Bank Transfer'], ['Salaries', 265000, 58, 'Bank Transfer'], ['Utilities', 42000, 49, 'Bank Transfer'],
    ['Marketing', 25000, 43, 'Card'], ['Courier', 12600, 36, 'Cash'], ['Repairs & Maintenance', 18500, 31, 'Cash'],
    ['Rent', 180000, 30, 'Bank Transfer'], ['Salaries', 270000, 27, 'Bank Transfer'], ['Utilities', 46500, 19, 'Bank Transfer'],
    ['Marketing', 32000, 12, 'Card'], ['Courier', 15800, 6, 'Cash'], ['Repairs & Maintenance', 9500, 2, 'Cash']
  ];
  const expenses = [];
  for (let i = 0; i < defs.length; i += 1) {
    const [categoryName, amount, age, paymentMethod] = defs[i];
    const expenseNumber = `DEMO-EXP-${String(i + 1).padStart(4, '0')}`;
    expenses.push(await upsert(Expense, { expenseNumber }, {
      expenseNumber, category: categories[categoryName]._id, categoryName, amountMinor: minor(amount), expenseDate: daysAgo(age),
      paymentMethod, description: `${SEED} realistic ${categoryName.toLowerCase()} expense`, reference: `TEST-${1000 + i}`,
      status: 'posted', createdBy: actor._id, updatedBy: actor._id
    }));
  }
  return expenses;
}

async function seedReturnsAndWarranty(sales, units, users) {
  const sale = sales[4];
  const sourceLine = sale.lines[0];
  const returnCase = await upsert(ReturnCase, { returnNumber: 'DEMO-RET-0001' }, {
    returnNumber: 'DEMO-RET-0001', sale: sale._id, customer: sale.customer, isWalkIn: sale.isWalkIn,
    customerSnapshot: sale.customerSnapshot, returnDate: daysAgo(16), reason: 'Cable packaging was damaged',
    lines: [{ saleLine: sourceLine._id, product: sourceLine.product, productName: sourceLine.productName, sku: sourceLine.sku, isSerialized: false, quantity: 1, unitPriceMinor: sourceLine.unitPriceMinor, unitCostMinor: sourceLine.unitCostMinor, refundMinor: sourceLine.unitPriceMinor, condition: 'sellable', resolution: 'refund', restock: true, notes: 'Inspected and returned to shelf' }],
    totalRefundMinor: sourceLine.unitPriceMinor, status: 'completed', refundMethod: 'Cash', notes: `${SEED} completed return`, resolvedAt: daysAgo(16), createdBy: users.manager._id, updatedBy: users.manager._id
  });
  const warrantyDefs = [
    ['DEMO-WAR-0001', sales[0], units['352099001000001'], 'Intermittent charging after cable connection', 'under_review', 'pending', 8],
    ['DEMO-WAR-0002', sales[1], units['356781001000001'], 'Speaker crackles at high volume', 'sent_for_repair', 'repair', 5],
    ['DEMO-WAR-0003', sales[3], units['353918001000001'], 'Battery health dropped unexpectedly', 'closed', 'repair', 22]
  ];
  const warranties = [];
  for (const [caseNumber, warrantySale, unit, issueDescription, status, resolution, age] of warrantyDefs) {
    const line = warrantySale.lines.find((item) => String(item.serializedUnit) === String(unit._id));
    warranties.push(await upsert(WarrantyCase, { caseNumber }, {
      caseNumber, sale: warrantySale._id, saleLine: line?._id, customer: warrantySale.customer,
      customerSnapshot: warrantySale.customerSnapshot, product: unit.product, serializedUnit: unit._id,
      issueDescription, status, resolution, resolutionNotes: status === 'closed' ? 'Device serviced and tested successfully' : '',
      receivedDate: daysAgo(age), resolvedDate: status === 'closed' ? daysAgo(age - 4) : null, createdBy: users.manager._id, updatedBy: users.manager._id
    }));
  }
  await SerializedUnit.updateOne({ _id: units['352099001000001']._id }, { $set: { status: 'under_warranty', warrantyReference: warranties[0]._id } });
  await SerializedUnit.updateOne({ _id: units['356781001000001']._id }, { $set: { status: 'under_warranty', warrantyReference: warranties[1]._id } });
  await SerializedUnit.updateOne({ _id: units['353918001000001']._id }, { $set: { status: 'sold', warrantyReference: warranties[2]._id } });
  return { returnCases: [returnCase], warranties };
}

async function seedInventoryHistory(products, purchases, sales, actor) {
  await StockMovement.deleteMany({ reason: { $regex: `^${SEED}` } });
  const movements = [];
  for (const [index, purchase] of purchases.entries()) {
    if (purchase.status !== 'confirmed') continue;
    for (const line of purchase.lines) {
      movements.push({ product: line.product, movementType: 'purchase', quantityChange: line.quantity, previousQuantity: 0, resultingQuantity: line.quantity, sourceType: 'Purchase', sourceId: purchase._id, unitCostMinor: line.unitCostMinor, responsibleUser: actor._id, reason: `${SEED} purchase receipt ${index + 1}`, createdAt: purchase.purchaseDate });
    }
  }
  for (const sale of sales) {
    for (const line of sale.lines) {
      movements.push({ product: line.product, serializedUnit: line.serializedUnit || null, movementType: 'sale', quantityChange: -line.quantity, previousQuantity: line.quantity + 5, resultingQuantity: 5, sourceType: 'Sale', sourceId: sale._id, unitCostMinor: line.unitCostMinor, responsibleUser: actor._id, reason: `${SEED} sale ${sale.invoiceNumber}`, createdAt: sale.saleDate });
    }
  }
  if (movements.length) await StockMovement.insertMany(movements);
  const product = products['DEMO-CLEAR-LIGHT'];
  const adjustment = await upsert(StockAdjustment, { adjustmentNumber: 'DEMO-ADJ-0001' }, {
    adjustmentNumber: 'DEMO-ADJ-0001', product: product._id, adjustmentType: 'decrease', quantity: 2,
    unitCostMinor: minor(700), reason: `${SEED} damaged packaging discovered during cycle count`, status: 'completed', approvedBy: actor._id, createdBy: actor._id
  });
  await upsert(StockMovement, { sourceType: 'StockAdjustment', sourceId: adjustment._id }, {
    product: product._id, movementType: 'damaged', quantityChange: -2, previousQuantity: 3, resultingQuantity: 1,
    sourceType: 'StockAdjustment', sourceId: adjustment._id, unitCostMinor: minor(700), responsibleUser: actor._id, reason: `${SEED} damaged stock adjustment`
  });
}

async function seedSupplierTransactions(suppliers, purchases, actor) {
  await SupplierTransaction.deleteMany({ reference: { $regex: `^${SEED}` } });
  const rows = [];
  for (let index = 0; index < suppliers.length; index += 1) {
    const supplier = suppliers[index];
    let balance = supplier.openingBalanceMinor || 0;
    if (balance) rows.push({ supplier: supplier._id, type: 'opening_balance', debitMinor: balance, creditMinor: 0, resultingBalanceMinor: balance, reference: `${SEED}-OPEN-${index + 1}`, notes: 'Opening payable', recordedBy: actor._id });
    for (const purchase of purchases.filter((item) => String(item.supplier) === String(supplier._id) && item.status === 'confirmed')) {
      balance += purchase.totalMinor;
      rows.push({ supplier: supplier._id, type: 'purchase', debitMinor: purchase.totalMinor, creditMinor: 0, resultingBalanceMinor: balance, purchase: purchase._id, reference: `${SEED}-${purchase.purchaseNumber}`, notes: 'Confirmed purchase', recordedBy: actor._id, createdAt: purchase.purchaseDate });
      if (purchase.paidMinor) {
        balance -= purchase.paidMinor;
        rows.push({ supplier: supplier._id, type: 'payment', debitMinor: 0, creditMinor: purchase.paidMinor, resultingBalanceMinor: balance, purchase: purchase._id, reference: `${SEED}-PAY-${purchase.purchaseNumber}`, notes: 'Supplier payment', recordedBy: actor._id, createdAt: purchase.purchaseDate });
      }
    }
    await Supplier.updateOne({ _id: supplier._id }, { $set: { payableBalanceMinor: balance } });
  }
  if (rows.length) await SupplierTransaction.insertMany(rows);
}

async function seedFinancialLedger(sales, payments, expenses, purchases, returnCases, actor) {
  await FinancialLedger.deleteMany({ reference: { $regex: `^${SEED}` } });
  const rows = [];
  for (const sale of sales) {
    rows.push({ account: 'sales_revenue', direction: 'credit', amountMinor: sale.totalMinor, sourceType: 'Sale', sourceId: sale._id, reference: `${SEED}-${sale.invoiceNumber}`, customer: sale.customer, occurredAt: sale.saleDate, recordedBy: actor._id });
    rows.push({ account: 'cogs', direction: 'debit', amountMinor: sale.costOfGoodsSoldMinor, sourceType: 'Sale', sourceId: sale._id, reference: `${SEED}-${sale.invoiceNumber}-COGS`, customer: sale.customer, occurredAt: sale.saleDate, recordedBy: actor._id });
  }
  for (const payment of payments) rows.push({ account: 'customer_collection', direction: 'debit', amountMinor: payment.amountMinor, sourceType: 'CustomerPayment', sourceId: payment._id, reference: `${SEED}-${payment.receiptNumber}`, customer: payment.customer, occurredAt: payment.paymentDate, recordedBy: actor._id });
  for (const expense of expenses) rows.push({ account: 'expense', direction: 'debit', amountMinor: expense.amountMinor, sourceType: 'Expense', sourceId: expense._id, reference: `${SEED}-${expense.expenseNumber}`, occurredAt: expense.expenseDate, recordedBy: actor._id, notes: expense.categoryName });
  for (const purchase of purchases.filter((item) => item.status === 'confirmed')) rows.push({ account: 'inventory_cost', direction: 'debit', amountMinor: purchase.totalMinor, sourceType: 'Purchase', sourceId: purchase._id, reference: `${SEED}-${purchase.purchaseNumber}`, supplier: purchase.supplier, occurredAt: purchase.purchaseDate, recordedBy: actor._id });
  for (const item of returnCases) rows.push({ account: 'sales_return', direction: 'debit', amountMinor: item.totalRefundMinor, sourceType: 'ReturnCase', sourceId: item._id, reference: `${SEED}-${item.returnNumber}`, customer: item.customer, occurredAt: item.returnDate, recordedBy: actor._id });
  await FinancialLedger.insertMany(rows);
}

async function seedOperations(products, suppliers, customers, users) {
  const modules = Object.keys(FEATURES);
  const records = [];
  for (let index = 0; index < modules.length; index += 1) {
    const module = modules[index];
    const feature = FEATURES[module];
    const statuses = feature.statuses;
    for (let variant = 0; variant < 2; variant += 1) {
      const sequence = index * 2 + variant + 1;
      const reference = `DEMO-${feature.prefix}${String(sequence).padStart(4, '0')}`;
      const status = statuses[Math.min(variant, statuses.length - 1)];
      records.push(await upsert(OperationsRecord, { reference }, {
        module, reference, title: `${feature.label} — test record ${variant + 1}`, status,
        customer: customers[(index + variant) % customers.length]._id, supplier: suppliers[(index + variant) % suppliers.length]._id,
        product: Object.values(products)[(index + variant) % Object.values(products).length]._id,
        assignedTo: variant ? users.manager._id : users.inventory._id, branchCode: variant ? 'LHR-02' : 'LHR-01',
        amountMinor: minor(2500 + sequence * 875), paidMinor: variant ? minor(1000 + sequence * 250) : 0,
        dueDate: variant ? daysAgo((index % 5) - 2) : daysFromNow((index % 8) + 1), scheduledAt: daysFromNow(index % 7),
        details: { seed: SEED, priority: index % 3 === 0 ? 'high' : 'normal', testScenario: feature.description },
        notes: `${SEED} record covering the ${feature.label.toLowerCase()} workflow`,
        history: [{ status, note: 'Seeded for complete workflow testing', at: daysAgo(index + 1), by: users.manager._id }],
        createdBy: users.manager._id, updatedBy: users.manager._id
      }));
    }
  }
  return records;
}

async function seedAuditLogs(users, products, sales, operations) {
  await AuditLog.deleteMany({ 'metadata.seed': SEED });
  const actors = Object.values(users);
  const actions = ['create', 'update', 'approve', 'login', 'export', 'status_change'];
  const logs = Array.from({ length: 30 }, (_, index) => {
    const entity = index % 3 === 0 ? products[Object.keys(products)[index % Object.keys(products).length]] : index % 3 === 1 ? sales[index % sales.length] : operations[index % operations.length];
    const entityType = index % 3 === 0 ? 'Product' : index % 3 === 1 ? 'Sale' : 'OperationsRecord';
    return {
      actor: actors[index % actors.length]._id, action: actions[index % actions.length], entityType, entityId: entity._id,
      changes: { scenario: `${SEED} audit event`, sequence: index + 1 }, metadata: { seed: SEED, source: 'seed-test-data' },
      ip: `192.168.10.${10 + (index % 20)}`, userAgent: 'CRM Test Data Seeder', createdAt: daysAgo(index, 9 + (index % 8))
    };
  });
  await AuditLog.insertMany(logs);
}

async function run() {
  if (process.env.NODE_ENV === 'production') throw new Error('Test data seeding is disabled in production.');
  validateEnv();
  await connectDatabase(env.mongoUri);
  const { users, password } = await seedUsers();
  await upsert(Settings, { singletonKey: 'business' }, {
    singletonKey: 'business', shopName: 'Mobile Hub Pakistan', phone: '+92 300 1234567', email: 'hello@mobilehub.test',
    address: 'Main Boulevard, Gulberg III, Lahore', currency: { code: 'PKR', symbol: 'Rs.', decimals: 2 },
    invoice: { prefix: 'INV-', nextNumber: 1001, padding: 6, footer: 'Thank you for choosing Mobile Hub Pakistan.' },
    paymentMethods: [{ name: 'Cash', enabled: true }, { name: 'Card', enabled: true }, { name: 'Bank Transfer', enabled: true }, { name: 'Easypaisa', enabled: true }],
    discount: { enabled: true, maximumPercent: 15, approvalAbovePercent: 7 }, tax: { enabled: false, name: 'Sales Tax', rate: 0 },
    lowStockThreshold: 5, timezone: 'Asia/Karachi', updatedBy: users.owner._id
  });
  const master = await seedMasterData(users.owner);
  const suppliers = await seedSuppliers(users.owner);
  const products = await seedProducts(master, users.owner);
  const purchases = await seedPurchases(products, suppliers, users.inventory);
  const units = await seedSerializedUnits(products, purchases, suppliers, users.inventory);
  const customers = await seedCustomers(users.cashier);
  const sales = await seedSales(products, units, customers, users);
  const payments = await seedPaymentsAndLedgers(customers, sales, users);
  const expenses = await seedExpenses(users.manager);
  const { returnCases, warranties } = await seedReturnsAndWarranty(sales, units, users);
  await seedInventoryHistory(products, purchases, sales, users.inventory);
  await seedSupplierTransactions(suppliers, purchases, users.manager);
  await seedFinancialLedger(sales, payments, expenses, purchases, returnCases, users.manager);
  const operations = await seedOperations(products, suppliers, customers, users);
  await seedAuditLogs(users, products, sales, operations);

  const counts = {
    users: await User.countDocuments({ email: { $in: ['owner@example.com', 'manager@example.com', 'cashier@example.com', 'inventory@example.com'] } }),
    products: await Product.countDocuments({ sku: /^DEMO-/ }), suppliers: await Supplier.countDocuments({ notes: new RegExp(SEED) }),
    customers: await Customer.countDocuments({ notes: new RegExp(SEED) }), purchases: await Purchase.countDocuments({ purchaseNumber: /^DEMO-/ }),
    sales: await Sale.countDocuments({ invoiceNumber: /^DEMO-/ }), payments: await CustomerPayment.countDocuments({ receiptNumber: /^DEMO-/ }),
    expenses: await Expense.countDocuments({ expenseNumber: /^DEMO-/ }), serializedUnits: await SerializedUnit.countDocuments({ imei1: /^(352099|356781|860112|353918)/ }),
    returns: returnCases.length, warranties: warranties.length, operations: await OperationsRecord.countDocuments({ reference: /^DEMO-/ })
  };
  console.log('\nTest data ready:', counts);
  console.log(`Test staff password: ${password}`);
  console.log('Staff accounts: manager@example.com, cashier@example.com, inventory@example.com');
  console.log('Owner account: owner@example.com (existing password is preserved)');
}

run()
  .catch((error) => { console.error(`Test data seed failed: ${error.stack || error.message}`); process.exitCode = 1; })
  .finally(async () => { if (mongoose.connection.readyState !== 0) await disconnectDatabase(); });
