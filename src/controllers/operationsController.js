const service = require('../services/operationsService');

async function index(req, res) { res.render('operations/index', { title: 'Business operations', breadcrumbs: [{ label: 'Operations' }], features: await service.dashboard() }); }
async function list(req, res) { const data = await service.list(req.params.module, req.query); res.render('operations/list', { title: data.config.label, breadcrumbs: [{ label: 'Operations', url: '/operations' }, { label: data.config.label }], module: req.params.module, query: req.query, ...data }); }
async function newForm(req, res) { const config = service.feature(req.params.module); res.render('operations/form', { title: `New ${config.label}`, breadcrumbs: [{ label: 'Operations', url: '/operations' }, { label: config.label, url: `/operations/${req.params.module}` }, { label: 'New' }], module: req.params.module, config, ...(await service.formOptions()), values: {} }); }
async function create(req, res) { const record = await service.create(req.params.module, req.body, req.user, req); req.flash('success', `${record.reference} created.`); res.redirect(`/operations/record/${record.id}`); }
async function show(req, res) { const data = await service.get(req.params.id); res.render('operations/show', { title: data.record.reference, breadcrumbs: [{ label: 'Operations', url: '/operations' }, { label: data.config.label, url: `/operations/${data.record.module}` }, { label: data.record.reference }], ...data }); }
async function status(req, res) { await service.updateStatus(req.params.id, req.body.status, req.body.note, req.user, req); req.flash('success', 'Status updated.'); res.redirect(`/operations/record/${req.params.id}`); }
async function audit(req, res) { res.render('operations/audit', { title: 'Audit log', breadcrumbs: [{ label: 'Administration' }, { label: 'Audit log' }], ...(await service.auditLogs(req.query)), query: req.query }); }
module.exports = { index, list, newForm, create, show, status, audit };
