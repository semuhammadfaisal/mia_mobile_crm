const mongoose = require('mongoose');
const logger = require('./logger');
const { env } = require('./env');

async function connectDatabase(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    autoIndex: process.env.NODE_ENV !== 'production',
    dbName: env.mongoDb,
    retryWrites: true,
    w: 'majority',
    serverSelectionTimeoutMS: 15000
  });
  logger.info({ database: mongoose.connection.name }, 'MongoDB connected');
  return mongoose.connection;
}

async function disconnectDatabase() {
  await mongoose.disconnect();
}

module.exports = { connectDatabase, disconnectDatabase };
