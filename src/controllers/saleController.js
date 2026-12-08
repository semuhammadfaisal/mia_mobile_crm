const service = require('../services/saleService');
const Product = require('../models/Product');
const Customer = require('../models/Customer');
const SerializedUnit = require('../models/SerializedUnit');
const { getSettings } = require('../services/settingsService');
const { toMinorUnits } = require('../utils/money');

function arr(v) { return Array.isArray(v) ? v : v === undefined ? [] : [v]; }
function mapSale(req) {
  const products = arr(req.body.product);
  const quantities = arr(req.body.quantity);
  const prices = arr(req.body.unitPrice);
  const discounts = arr(req.body.lineDiscount);
  const serializedUnits = arr(req.body.serializedUnit);
  const lines = products.map((product, i) => ({
    product,
    quantity: Number(quantities[i] || 1),
    originalUnitPriceMinor: toMinorUnits(prices[i] || 0),
    originalDiscountMinor: toMinorUnits(discounts[i] || 0),
    serializedUnit: serializedUnits[i] || undefined
  }));
  return {
    currency: req.validated.currency,
    myrToPkrRate: req.validated.myrToPkrRate,
    customer: req.validated.customer || undefined,
    isWalkIn: req.body.isWalkIn === 'true' || req.body.isWalkIn === true,
    saleDate: req.validated.saleDate,
    dueDate: req.validated.dueDate,
    originalDiscountMinor: req.validated.discount,
    originalPaidMinor: req.validated.paid,
    paymentMethod: req.validated.paymentMethod,
    notes: req.validated.notes,
    lines
  };
}

async function index(req, res) {
  res.render('sales/index', { title: 'Sales & POS', breadcrumbs: [{ label: 'Sales' }], ...(await service.list(req.query)), query: req.query });
}
async function pos(req, res) {
  const [products, customers, settings] = await Promise.all([
    Product.find({ isActive: true }).select('+purchaseCostMinor +averageCostMinor').sort('name'),
    Customer.find({ isActive: true, isWalkIn: { $ne: true } }).sort('name').select('name phone'),
    getSettings()
  ]);
  const canCost = req.user.role.permissions.includes('reports.cost_profit');
  res.render('sales/pos', { title: 'Point of Sale', breadcrumbs: [{ label: 'Sales', url: '/sales' }, { label: 'POS' }], products, customers, settings, canCost, sale: null, values: { saleDate: new Date().toISOString().slice(0,10), isWalkIn: true, currency: 'PKR' }, errors: [] });
}
async function create(req, res) {
  const sale = await service.createDraft(mapSale(req), req.user);
  const action = req.body.action;
  if (action === 'confirm') {
    await service.confirm(sale._id, req.user);
    req.flash('success', 'Sale confirmed and invoice generated.');
    return res.redirect(`/sales/${sale._id}`);
  }
  req.flash('success', 'Draft sale saved.'); res.redirect(`/sales/${sale._id}`);
}
async function show(req, res) {
  const sale = await service.get(req.params.id);
  res.render('sales/show', { title: `Invoice ${sale.invoiceNumber}`, breadcrumbs: [{ label: 'Sales', url: '/sales' }, { label: sale.invoiceNumber }], sale });
}
async function edit(req, res) {
  const sale = await service.get(req.params.id);
  if (sale.status !== 'draft') { req.flash('danger', 'Only draft sales can be edited.'); return res.redirect(`/sales/${sale.id}`); }
  const [products, customers, settings] = await Promise.all([
    Product.find({ isActive: true }).select('+purchaseCostMinor +averageCostMinor').sort('name'),
    Customer.find({ isActive: true, isWalkIn: { $ne: true } }).sort('name').select('name phone'),
    getSettings()
  ]);
  const canCost = req.user.role.permissions.includes('reports.cost_profit');
  res.render('sales/pos', { title: `Edit ${sale.invoiceNumber}`, breadcrumbs: [{ label: 'Sales', url: '/sales' }, { label: sale.invoiceNumber }], products, customers, settings, canCost, sale, values: sale.toObject(), errors: [] });
}
async function update(req, res) {
  await service.updateDraft(req.params.id, mapSale(req), req.user);
  if (req.body.action === 'confirm') {
    await service.confirm(req.params.id, req.user);
    req.flash('success', 'Sale confirmed and invoice generated.');
  } else {
    req.flash('success', 'Draft sale updated.');
  }
  res.redirect(`/sales/${req.params.id}`);
}
async function confirm(req, res) {
  await service.confirm(req.params.id, req.user);
  req.flash('success', 'Sale confirmed and invoice generated.'); res.redirect(`/sales/${req.params.id}`);
}
async function reverse(req, res) {
  await service.reverse(req.params.id, req.body.reason, req.user);
  req.flash('success', 'Sale reversed.'); res.redirect(`/sales/${req.params.id}`);
}
async function invoice(req, res) {
  const sale = await service.get(req.params.id);
  const settings = await getSettings();
  res.render('sales/invoice', { layout: false, title: `Invoice ${sale.invoiceNumber}`, sale, settings });
}
async function searchProducts(req, res) {
  const q = String(req.query.q || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!q) return res.json({ items: [] });
  const items = await Product.find({ isActive: true, $or: [{ name: { $regex: q, $options: 'i' } }, { sku: { $regex: q, $options: 'i' } }] }).limit(20).select('name sku sellingPriceMinor stockQuantity isSerialized productType');
  res.json({ items });
}
async function availableUnits(req, res) {
  const units = await SerializedUnit.find({ product: req.params.productId, status: 'in_stock' }).select('imei1 imei2 serialNumber acquisitionCostMinor').limit(100);
  const canCost = req.user.role.permissions.includes('reports.cost_profit');
  res.json({ items: units.map((u) => ({ id: u._id, imei1: u.imei1, imei2: u.imei2, serialNumber: u.serialNumber, acquisitionCostMinor: canCost ? u.acquisitionCostMinor : undefined })) });
}

module.exports = { index, pos, create, show, edit, update, confirm, reverse, invoice, searchProducts, availableUnits };
