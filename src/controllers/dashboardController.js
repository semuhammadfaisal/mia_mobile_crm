const reportService = require('../services/reportService');
const { rangeFromQuery } = require('../utils/dateRange');

async function index(req, res) {
  const range = rangeFromQuery(req.query);
  const data = await reportService.dashboardSummary(req.query);
  const perms = req.user.role.permissions || [];
  const canCost = perms.includes('reports.cost_profit');
  res.render('dashboard/index', {
    title: 'Dashboard',
    breadcrumbs: [{ label: 'Dashboard' }],
    range: data.range,
    kpis: data.kpis,
    recentSales: data.recentSales,
    recentPayments: data.recentPayments,
    openWarranty: data.openWarranty,
    canCost,
    query: req.query
  });
}

async function chart(req, res) {
  const type = req.params.type;
  const perms = req.user.role.permissions || [];
  const canCost = perms.includes('reports.cost_profit');
  const map = {
    sales: () => reportService.salesTrend(req.query),
    'gross-profit': () => canCost ? reportService.salesTrend(req.query) : Promise.resolve([]),
    expenses: () => reportService.expenseTrend(req.query),
    'sales-vs-collections': () => reportService.salesVsCollections(req.query),
    'sales-by-category': () => reportService.salesByCategory(req.query),
    'top-products': () => reportService.topSellingProducts(req.query),
    'payment-methods': () => reportService.paymentMethodDistribution(req.query),
    'receivables-aging': () => reportService.outstandingReceivablesAging(),
    'stock-distribution': () => canCost ? reportService.stockDistribution() : reportService.stockDistribution().then(rows => rows.map(r => ({ ...r, value: undefined }))),
  };
  const fn = map[type];
  if (!fn) return res.status(404).json({ error: 'Unknown chart' });
  const data = await fn();
  res.json({ data });
}

module.exports = { index, chart };