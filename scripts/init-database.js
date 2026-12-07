require('dotenv').config();
const mongoose = require('mongoose');
const { env, validateEnv } = require('../src/config/env');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const { seedDefaultRoles } = require('../src/services/roleService');
const settingsService = require('../src/services/settingsService');
const User = require('../src/models/User'); const Role = require('../src/models/Role'); const Settings = require('../src/models/Settings'); const AuditLog = require('../src/models/AuditLog'); const Counter = require('../src/models/Counter');
const MasterData = require('../src/models/MasterData'); const Product = require('../src/models/Product'); const Supplier = require('../src/models/Supplier'); const Purchase = require('../src/models/Purchase'); const SerializedUnit = require('../src/models/SerializedUnit'); const IdentifierRegistry = require('../src/models/IdentifierRegistry'); const StockMovement = require('../src/models/StockMovement'); const StockAdjustment = require('../src/models/StockAdjustment'); const SupplierTransaction = require('../src/models/SupplierTransaction'); const Migration = require('../src/models/Migration');
const OperationsRecord = require('../src/models/OperationsRecord');
const { runMigrations } = require('../src/services/migrationService');

(async () => {
  try {
    validateEnv(); await connectDatabase(env.mongoUri); await seedDefaultRoles(); await runMigrations(); await settingsService.getSettings();
    await Promise.all([User,Role,Settings,AuditLog,Counter,MasterData,Product,Supplier,Purchase,SerializedUnit,IdentifierRegistry,StockMovement,StockAdjustment,SupplierTransaction,Migration,OperationsRecord].map((model)=>model.syncIndexes()));
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName) console.warn('Warning: MongoDB is not a replica set. Transactions require the documented replica-set setup.');
    console.log('Database indexes, roles, and default settings are ready.');
  } catch (error) { console.error(`Database initialization failed: ${error.message}`); process.exitCode = 1; }
  finally { await disconnectDatabase(); }
})();
