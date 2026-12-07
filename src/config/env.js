const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function int(name, fallback) {
  const value = Number.parseInt(process.env[name] || `${fallback}`, 10);
  if (!Number.isFinite(value)) throw new Error(`${name} must be an integer`);
  return value;
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: int('PORT', 3000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mobile_shop_crm?replicaSet=rs0',
  mongoDb: process.env.MONGODB_DB || 'mobile_shop_crm',
  sessionSecret: process.env.SESSION_SECRET || '',
  sessionMaxAge: int('SESSION_MAX_AGE_MS', 8 * 60 * 60 * 1000),
  trustProxy: int('TRUST_PROXY', 0),
  logLevel: process.env.LOG_LEVEL || 'info',
  bcryptRounds: int('BCRYPT_ROUNDS', 12),
  isProduction: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test'
};

function validateEnv() {
  if (!env.mongoUri) throw new Error('MONGODB_URI is required');
  if (!env.isTest && env.sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET must contain at least 32 characters');
  }
}

module.exports = { env, validateEnv };
