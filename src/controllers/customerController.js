const service = require('../services/customerService');
const Sale = require('../models/Sale');
const { toMinorUnits } = require('../utils/money');

async function index(req, res) {
  const canFinancial = req.user.role.permissions.includes('customers.manage') || req.user.role.permissions.includes('reports.cost_profit');
  const result = await service.list(req.query, canFinancial);
  res.render('customers/index', { title: 'Customers', breadcrumbs: [{ label: 'Customers' }], ...result, query: req.query, canFinancial });
}
async function showCreate(req, res) {
  res.render('customers/form', { title: 'New customer', breadcrumbs: [{ label: 'Customers', url: '/customers' }, { label: 'New' }], customer: null, values: { isActive: true }, errors: [] });
}
async function create(req, res) {
  const canOpening = req.user.role.permissions.includes('customers.manage');
  const openingBalanceMinor = canOpening ? req.validated.openingBalance : 0;
  const customer = await service.create({ ...req.validated, openingBalanceMinor }, req.user);
  req.flash('success', 'Customer created.'); res.redirect(`/customers/${customer.id}`);
}
async function showEdit(req, res) {
  const { customer } = await service.details(req.params.id, false);
  res.render('customers/form', { title: 'Edit customer', breadcrumbs: [{ label: 'Customers', url: '/customers' }, { label: customer.name }], customer, values: customer.toObject(), errors: [] });
}
async function update(req, res) {
  await service.update(req.params.id, req.validated, req.user);
  req.flash('success', 'Customer updated.'); res.redirect(`/customers/${req.params.id}`);
}
async function show(req, res) {
  const canFinancial = req.user.role.permissions.includes('customers.manage') || req.user.role.permissions.includes('reports.cost_profit');
  const data = await service.details(req.params.id, canFinancial);
  res.render('customers/show', { title: data.customer.name, breadcrumbs: [{ label: 'Customers', url: '/customers' }, { label: data.customer.name }], ...data, canFinancial });
}
async function search(req, res) {
  res.json({ items: await service.search(req.query.q || '') });
}
module.exports = { index, showCreate, create, showEdit, update, show, search };