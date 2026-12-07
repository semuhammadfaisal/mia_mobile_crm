const service = require('../services/customerPaymentService');
const Customer = require('../models/Customer');
const Sale = require('../models/Sale');
const { toMinorUnits } = require('../utils/money');

function map(req) {
  const allocSales = Array.isArray(req.body.allocSale) ? req.body.allocSale : req.body.allocSale ? [req.body.allocSale] : [];
  const allocAmounts = Array.isArray(req.body.allocAmount) ? req.body.allocAmount : req.body.allocAmount ? [req.body.allocAmount] : [];
  const allocations = allocSales.map((sale, i) => ({ sale, amountMinor: toMinorUnits(allocAmounts[i] || 0) })).filter((a) => a.sale && a.amountMinor > 0);
  return { customer: req.validated.customer, amountMinor: req.validated.amount, paymentMethod: req.validated.paymentMethod, paymentDate: req.validated.paymentDate, notes: req.validated.notes, allocations };
}
async function index(req, res) { res.render('payments/index', { title: 'Customer payments', breadcrumbs: [{ label: 'Customers', url: '/customers' }, { label: 'Payments' }], ...(await service.list(req.query)), query: req.query }); }
async function showCreate(req, res) {
  const customers = await Customer.find({ isActive: true, isWalkIn: { $ne: true } }).select('+receivableBalanceMinor').sort('name');
  const selectedCustomer = req.query.customer || '';
  const invoices = selectedCustomer ? await Sale.find({ customer: selectedCustomer, status: { $in: ['confirmed', 'partially_returned'] }, outstandingMinor: { $gt: 0 } }).sort({ saleDate: 1 }) : [];
  res.render('payments/form', { title: 'Record payment', breadcrumbs: [{ label: 'Payments', url: '/payments' }, { label: 'New' }], customers, invoices, values: { customer: selectedCustomer, paymentDate: new Date().toISOString().slice(0,10), paymentMethod: 'Cash' }, errors: [] });
}
async function create(req, res) { const payment = await service.create(map(req), req.user); req.flash('success', 'Payment recorded.'); res.redirect(`/payments/${payment.id}`); }
async function show(req, res) { res.render('payments/show', { title: 'Payment receipt', breadcrumbs: [{ label: 'Payments', url: '/payments' }, { label: 'Receipt' }], payment: await service.get(req.params.id) }); }
async function reverse(req, res) { await service.reverse(req.params.id, req.body.reason, req.user); req.flash('success', 'Payment reversed.'); res.redirect(`/payments/${req.params.id}`); }
module.exports = { index, showCreate, create, show, reverse };