const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const helmet = require('helmet');
const pinoHttp = require('pino-http');
const methodOverride = require('method-override');
const expressLayouts = require('express-ejs-layouts');
const { env } = require('./config/env');
const logger = require('./config/logger');
const csrfProtection = require('./middleware/csrf');
const flash = require('./middleware/flash');
const { loadCurrentUser, requireAuth } = require('./middleware/auth');
const authorize = require('./middleware/authorize');
const asyncHandler = require('./utils/asyncHandler');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { formatDate } = require('./utils/date');
const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const userRoutes = require('./routes/userRoutes');
const roleRoutes = require('./routes/roleRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const masterDataRoutes = require('./routes/masterDataRoutes');
const productRoutes = require('./routes/productRoutes');
const supplierRoutes = require('./routes/supplierRoutes');
const purchaseRoutes = require('./routes/purchaseRoutes');
const stockRoutes = require('./routes/stockRoutes');
const customerRoutes = require('./routes/customerRoutes');
const saleRoutes = require('./routes/saleRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const expenseRoutes = require('./routes/expenseRoutes');
const returnRoutes = require('./routes/returnRoutes');
const warrantyRoutes = require('./routes/warrantyRoutes');
const reportRoutes = require('./routes/reportRoutes');
const searchRoutes = require('./routes/searchRoutes');
const operationsRoutes = require('./routes/operationsRoutes');
const guideRoutes = require('./routes/guideRoutes');
const operationsController = require('./controllers/operationsController');

function createApp(options = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.set('layout', 'layouts/main');
  app.use(expressLayouts);
  app.use(helmet({ contentSecurityPolicy: { directives: { 'script-src': ["'self'", 'https://cdn.jsdelivr.net'], 'style-src': ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net', 'https://fonts.googleapis.com'], 'font-src': ["'self'", 'https://fonts.gstatic.com', 'https://cdn.jsdelivr.net'], 'img-src': ["'self'", 'data:'] } } }));
  app.use(pinoHttp({ logger, genReqId: (req, res) => req.headers['x-request-id'] || crypto.randomUUID() }));
  app.use(express.static(path.join(process.cwd(), 'public'), { maxAge: env.isProduction ? '1d' : 0, etag: true }));
  app.use(express.urlencoded({ extended: true, limit: '500kb', parameterLimit: 5000 }));
  app.use(express.json({ limit: '100kb' }));
  app.use(methodOverride('_method'));
  app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));
  const store = options.sessionStore || MongoStore.create({ mongoUrl: options.mongoUri || env.mongoUri, ttl: Math.ceil(env.sessionMaxAge / 1000), touchAfter: 24 * 3600 });
  app.use(session({
    name: 'mshop.sid', secret: options.sessionSecret || env.sessionSecret, store, resave: false, saveUninitialized: false, rolling: true,
    cookie: { httpOnly: true, secure: env.isProduction, sameSite: 'lax', maxAge: env.sessionMaxAge }
  }));
  app.use(flash);
  app.use(loadCurrentUser);
  app.use((req, res, next) => {
    res.locals.currentPath = req.path; res.locals.requestId = req.id; res.locals.formatDate = formatDate;
    res.locals.formatMoney = (minor = 0) => new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 2 }).format((minor || 0) / 100);
    res.locals.pageUrl = (page) => { const params = new URLSearchParams(req.query); params.set('page', page); return `?${params.toString()}`; };
    if (!res.locals.can) res.locals.can = () => false;
    next();
  });
  // Multipart fields must be parsed before CSRF validation. Uploads remain in
  // memory until authorization, CSRF, and input validation all succeed.
  app.use('/settings', requireAuth, settingsRoutes);
  app.use(csrfProtection);
  app.get('/', (req, res) => res.redirect(req.user ? '/dashboard' : '/login'));
  app.use(authRoutes);
  app.use('/dashboard', requireAuth, dashboardRoutes);
  app.use('/user-guide', requireAuth, guideRoutes);
  app.use('/users', requireAuth, userRoutes);
  app.use('/roles', requireAuth, roleRoutes);
  app.use('/inventory/master-data', requireAuth, masterDataRoutes);
  app.use('/inventory', requireAuth, stockRoutes);
  app.use('/products', requireAuth, productRoutes);
  app.use('/suppliers', requireAuth, supplierRoutes);
  app.use('/purchases', requireAuth, purchaseRoutes);
  app.use('/customers', requireAuth, customerRoutes);
  app.use('/sales', requireAuth, saleRoutes);
  app.use('/payments', requireAuth, paymentRoutes);
  app.use('/expenses', requireAuth, expenseRoutes);
  app.use('/returns', requireAuth, returnRoutes);
  app.use('/warranty', requireAuth, warrantyRoutes);
  app.use('/reports', requireAuth, reportRoutes);
  app.use('/search', requireAuth, searchRoutes);
  app.use('/operations', requireAuth, operationsRoutes);
  app.get('/audit', requireAuth, authorize('audit.view'), asyncHandler(operationsController.audit));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
module.exports = createApp;
