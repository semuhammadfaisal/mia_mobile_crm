require('dotenv').config();
const { env, validateEnv } = require('../src/config/env');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const { seedDefaultRoles } = require('../src/services/roleService');

(async () => {
  try { validateEnv(); await connectDatabase(env.mongoUri); const roles = await seedDefaultRoles(); console.log(`Ready: ${roles.length} default roles.`); }
  catch (error) { console.error(`Role initialization failed: ${error.message}`); process.exitCode = 1; }
  finally { await disconnectDatabase(); }
})();
