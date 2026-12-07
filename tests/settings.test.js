const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const settingsService = require('../src/services/settingsService');
let mongo;
beforeAll(async () => { mongo = await MongoMemoryServer.create(); await mongoose.connect(mongo.getUri()); });
afterAll(async () => { await mongoose.disconnect(); await mongo.stop(); });
test('creates secure Pakistan-focused defaults once', async () => { const first = await settingsService.getSettings(); const second = await settingsService.getSettings(); expect(first.id).toBe(second.id); expect(first.currency.code).toBe('PKR'); expect(first.timezone).toBe('Asia/Karachi'); expect(first.paymentMethods.map((m) => m.name)).toContain('Cash'); });
