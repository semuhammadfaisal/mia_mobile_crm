const pino = require('pino');
const { env } = require('./env');

module.exports = pino({
  level: env.logLevel,
  redact: ['req.headers.cookie', 'req.body.password', 'req.body.currentPassword', 'req.body.newPassword']
});
