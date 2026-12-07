const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { app, csrfFrom } = require('./helpers');
const { seedDefaultRoles } = require('../src/services/roleService');
const Role = require('../src/models/Role'); const User = require('../src/models/User');
let mongo;
beforeAll(async () => { mongo = await MongoMemoryServer.create(); await mongoose.connect(mongo.getUri()); await seedDefaultRoles(); const role = await Role.findOne({ key: 'owner' }); const user = new User({ name: 'Owner', email: 'owner@example.com', role: role._id }); await user.setPassword('StrongPassword!123'); await user.save(); });
afterAll(async () => { await mongoose.disconnect(); await mongo.stop(); });
beforeEach(async () => { await mongoose.connection.collection('sessions').deleteMany({}).catch(() => {}); });
test('rejects protected routes for guests', async () => { const response = await request(app()).get('/users'); expect(response.status).toBe(302); expect(response.headers.location).toMatch(/^\/login/); });
test('rejects invalid credentials and accepts valid credentials', async () => {
  const agent = request.agent(app()); let page = await agent.get('/login'); let token = csrfFrom(page.text);
  let response = await agent.post('/login').type('form').send({ _csrf: token, email: 'owner@example.com', password: 'wrong' }); expect(response.status).toBe(401);
  page = await agent.get('/login'); token = csrfFrom(page.text); response = await agent.post('/login').type('form').send({ _csrf: token, email: 'owner@example.com', password: 'StrongPassword!123' }); expect(response.status).toBe(302); expect(response.headers.location).toBe('/dashboard');
});
test('blocks state changes without a CSRF token', async () => { const response = await request(app()).post('/login').type('form').send({ email: 'owner@example.com', password: 'StrongPassword!123' }); expect(response.status).toBe(403); });
test('renders every Phase 2 module shell for an authorized owner', async () => {
  const agent = request.agent(app()); let page = await agent.get('/login');
  await agent.post('/login').type('form').send({ _csrf: csrfFrom(page.text), email: 'owner@example.com', password: 'StrongPassword!123' });
  for (const path of ['/products','/products/new','/inventory/stock','/inventory/serialized','/inventory/movements','/inventory/master-data','/suppliers','/suppliers/new','/purchases','/purchases/new']) {
    const response = await agent.get(path); expect(response.status).toBe(200); expect(response.text).toContain('Mobile Shop');
  }
});
test('renders the extended operations and audit shells for an authorized owner', async () => {
  const agent = request.agent(app()); const page = await agent.get('/login');
  await agent.post('/login').type('form').send({ _csrf: csrfFrom(page.text), email: 'owner@example.com', password: 'StrongPassword!123' });
  for (const path of ['/operations', '/operations/repairs', '/operations/repairs/new', '/audit']) {
    const response = await agent.get(path); expect(response.status).toBe(200); expect(response.text).toContain('Mobile Shop');
  }
});
test('renders the new sale screen without treating new as a sale id', async () => {
  const agent = request.agent(app()); const page = await agent.get('/login');
  await agent.post('/login').type('form').send({ _csrf: csrfFrom(page.text), email: 'owner@example.com', password: 'StrongPassword!123' });
  const response = await agent.get('/sales/new');
  expect(response.status).toBe(200);
  expect(response.text).toContain('Point of Sale');
});
test('renders the complete user guide for an authorized user', async () => {
  const agent = request.agent(app()); const page = await agent.get('/login');
  await agent.post('/login').type('form').send({ _csrf: csrfFrom(page.text), email: 'owner@example.com', password: 'StrongPassword!123' });
  const response = await agent.get('/user-guide');
  expect(response.status).toBe(200);
  expect(response.text).toContain('Mobile Shop CRM User Guide');
  expect(response.text).toContain('Extended Operations');
});
test('accepts a CSRF-protected multipart business settings update', async () => {
  const agent = request.agent(app());
  let page = await agent.get('/login');
  await agent.post('/login').type('form').send({ _csrf: csrfFrom(page.text), email: 'owner@example.com', password: 'StrongPassword!123' });
  page = await agent.get('/settings');
  const response = await agent.put('/settings')
    .field('_csrf', csrfFrom(page.text)).field('shopName', 'Verified Mobile Shop').field('phone', '03001234567').field('email', 'shop@example.com')
    .field('address', 'Karachi').field('currencyCode', 'PKR').field('currencySymbol', 'Rs.').field('currencyDecimals', '2')
    .field('invoicePrefix', 'INV-').field('invoicePadding', '6').field('invoiceFooter', 'Thank you')
    .field('timezone', 'Asia/Karachi').field('lowStockThreshold', '5').field('discountEnabled', 'true')
    .field('maximumDiscountPercent', '10').field('discountApprovalPercent', '5').field('taxName', 'Sales Tax')
    .field('taxRate', '0').field('paymentMethods', 'Cash');
  expect(response.status).toBe(302);
  expect(response.headers.location).toBe('/settings');
});
