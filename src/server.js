const { env, validateEnv } = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/database');
const logger = require('./config/logger');
const createApp = require('./app');

let server;
async function start() {
  validateEnv();
  await connectDatabase(env.mongoUri);
  const app = createApp();
  server = app.listen(env.port, () => logger.info({ port: env.port }, 'Mobile Shop CRM is running'));
}
async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down');
  if (server) await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (error) => { logger.fatal({ err: error }, 'Unhandled rejection'); shutdown('unhandledRejection'); });
start().catch((error) => { logger.fatal({ err: error }, 'Application failed to start'); process.exit(1); });
