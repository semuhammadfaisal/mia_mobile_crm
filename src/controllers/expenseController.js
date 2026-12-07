const service = require('../services/expenseService');
const { getSettings } = require('../services/settingsService');

async function index(req, res) {
  const [data, categories] = await Promise.all([service.list(req.query), service.listCategories()]);
  res.render('expenses/index', { title: 'Expenses', breadcrumbs: [{ label: 'Expenses' }], ...data, categories, query: req.query });
}
async function showCreate(req, res) {
  const [categories, settings] = await Promise.all([service.listCategories(), getSettings()]);
  res.render('expenses/form', { title: 'Record expense', breadcrumbs: [{ label: 'Expenses', url: '/expenses' }, { label: 'New' }], expense: null, categories, settings, values: { expenseDate: new Date().toISOString().slice(0,10), paymentMethod: 'Cash' }, errors: [] });
}
async function create(req, res) { const e = await service.create(req.validated, req.user); req.flash('success', 'Expense recorded.'); res.redirect('/expenses'); }
async function showEdit(req, res) {
  const [expense, categories, settings] = await Promise.all([service.get(req.params.id), service.listCategories(), getSettings()]);
  res.render('expenses/form', { title: 'Edit expense', breadcrumbs: [{ label: 'Expenses', url: '/expenses' }, { label: expense.expenseNumber }], expense, categories, settings, values: expense.toObject(), errors: [] });
}
async function update(req, res) { await service.update(req.params.id, req.validated, req.user); req.flash('success', 'Expense updated.'); res.redirect('/expenses'); }
async function reverse(req, res) { await service.reverse(req.params.id, req.body.reason, req.user); req.flash('success', 'Expense reversed.'); res.redirect('/expenses'); }
async function categories(req, res) { res.render('expenses/categories', { title: 'Expense categories', breadcrumbs: [{ label: 'Expenses', url: '/expenses' }, { label: 'Categories' }], categories: await service.listCategories() }); }
async function createCategory(req, res) { await service.createCategory(req.body, req.user); req.flash('success', 'Category created.'); res.redirect('/expenses/categories'); }
async function updateCategory(req, res) { await service.updateCategory(req.params.id, { ...req.body, isActive: req.body.isActive === 'true' }); req.flash('success', 'Category updated.'); res.redirect('/expenses/categories'); }
module.exports = { index, showCreate, create, showEdit, update, reverse, categories, createCategory, updateCategory };