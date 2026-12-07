const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const OperationsRecord = require('../src/models/OperationsRecord');
const { FEATURES } = require('../src/config/operations');
const service = require('../src/services/operationsService');

let replset;
beforeAll(async () => { replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); await mongoose.connect(replset.getUri()); });
afterAll(async () => { await mongoose.disconnect(); await replset.stop(); });
beforeEach(async () => { await mongoose.connection.db.dropDatabase(); });

test('all requested workflow modules are configured', () => {
  expect(Object.keys(FEATURES)).toHaveLength(18);
  for (const config of Object.values(FEATURES)) expect(config).toEqual(expect.objectContaining({ label: expect.any(String), prefix: expect.any(String), statuses: expect.any(Array), fields: expect.any(Array) }));
});

test('creates an installment record and protects overpayment', async () => {
  const actor = { _id: new mongoose.Types.ObjectId() };
  const record = await service.create('installments', { title: 'Phone plan', status: 'active', amount: '1000', paid: '200', installmentAmount: '200' }, actor);
  expect(record.reference).toMatch(/^INS-/); expect(record.amountMinor).toBe(100000); expect(record.paidMinor).toBe(20000);
  await expect(service.create('installments', { title: 'Bad plan', amount: '100', paid: '101' }, actor)).rejects.toMatchObject({ code: 'INVALID_PAYMENT' });
});

test('enforces module-specific status transitions and records history', async () => {
  const actor = { _id: new mongoose.Types.ObjectId() };
  const record = await service.create('repairs', { title: 'Screen replacement' }, actor);
  await service.updateStatus(record.id, 'ready', 'Repair complete', actor);
  const saved = await OperationsRecord.findById(record.id);
  expect(saved.status).toBe('ready'); expect(saved.history).toHaveLength(2);
  await expect(service.updateStatus(record.id, 'settled', '', actor)).rejects.toMatchObject({ code: 'INVALID_STATUS' });
});

test('rejects unbalanced journals and calculates count variance', async () => {
  const actor = { _id: new mongoose.Types.ObjectId() };
  await expect(service.create('accounting', { title: 'Bad journal', debit: '100', credit: '90' }, actor)).rejects.toMatchObject({ code: 'UNBALANCED_JOURNAL' });
  const count = await service.create('stocktakes', { title: 'Accessory count', expectedQty: '10', countedQty: '8' }, actor);
  expect(count.details.variance).toBe('-2');
});
