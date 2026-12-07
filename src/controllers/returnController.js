const service = require('../services/returnService');
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const { toMinorUnits } = require('../utils/money');

async function index(req, res) { res.render('returns/index', { title: 'Returns', breadcrumbs: [{ label: 'Sales', url: '/sales' }, { label: 'Returns' }], ...(await service.list(req.query)), query: req.query }); }
async function showCreate(req, res) {
  const sale = req.query.sale ? await Sale.findById(req.query.sale).populate('customer', 'name') : null;
  const products = await Product.find({ isActive: true }).sort('name').select('name sku isSerialized');
  res.render('returns/form', { title: 'New return', breadcrumbs: [{ label: 'Returns', url: '/returns' }, { label: 'New' }], sale, products, values: {}, errors: [] });
}
async function create(req, res) {
  const rawLines = Array.isArray(req.body.saleLine) ? req.body.saleLine : [req.body.saleLine];
  const lines = rawLines.map((saleLine, i) => ({
    saleLine,
    quantity: Number((Array.isArray(req.body.quantity)?req.body.quantity[i]:req.body.quantity) || 1),
    condition: (Array.isArray(req.body.condition)?req.body.condition[i]:req.body.condition) || 'sellable',
    resolution: (Array.isArray(req.body.resolution)?req.body.resolution[i]:req.body.resolution) || 'refund',
    refundMinor: toMinorUnits((Array.isArray(req.body.refund)?req.body.refund[i]:req.body.refund) || 0),
    replacementProduct: (Array.isArray(req.body.replacementProduct)?req.body.replacementProduct[i]:req.body.replacementProduct) || undefined,
    replacementSerializedUnit: (Array.isArray(req.body.replacementSerializedUnit)?req.body.replacementSerializedUnit[i]:req.body.replacementSerializedUnit) || undefined,
    notes: (Array.isArray(req.body.lineNotes)?req.body.lineNotes[i]:req.body.lineNotes) || ''
  }));
  const item = await service.create({ sale: req.body.sale, reason: req.body.reason, refundMethod: req.body.refundMethod, notes: req.body.notes, lines }, req.user);
  req.flash('success', 'Return case recorded.'); res.redirect(`/returns/${item.id}`);
}
async function show(req, res) { res.render('returns/show', { title: 'Return case', breadcrumbs: [{ label: 'Returns', url: '/returns' }, { label: 'Details' }], item: await service.get(req.params.id) }); }
module.exports = { index, showCreate, create, show };