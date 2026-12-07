const service = require('../services/warrantyService');
const Sale = require('../models/Sale');
const Product = require('../models/Product');

async function index(req, res) { res.render('warranty/index', { title: 'Warranty cases', breadcrumbs: [{ label: 'Sales', url: '/sales' }, { label: 'Warranty' }], ...(await service.list(req.query)), query: req.query }); }
async function showCreate(req, res) {
  const sale = req.query.sale ? await Sale.findById(req.query.sale) : null;
  res.render('warranty/form', { title: 'New warranty case', breadcrumbs: [{ label: 'Warranty', url: '/warranty' }, { label: 'New' }], sale, item: null, values: {}, errors: [] });
}
async function create(req, res) {
  const item = await service.create({ sale: req.body.sale, saleLine: req.body.saleLine, serializedUnit: req.body.serializedUnit || undefined, issueDescription: req.body.issueDescription, receivedDate: req.body.receivedDate }, req.user);
  req.flash('success', 'Warranty case created.'); res.redirect(`/warranty/${item.id}`);
}
async function show(req, res) {
  const item = await service.get(req.params.id);
  const products = await Product.find({ isActive: true }).sort('name').select('name sku isSerialized');
  res.render('warranty/show', { title: item.caseNumber, breadcrumbs: [{ label: 'Warranty', url: '/warranty' }, { label: item.caseNumber }], item, products });
}
async function update(req, res) {
  await service.update(req.params.id, req.body, req.user);
  req.flash('success', 'Warranty case updated.'); res.redirect(`/warranty/${req.params.id}`);
}
module.exports = { index, showCreate, create, show, update };