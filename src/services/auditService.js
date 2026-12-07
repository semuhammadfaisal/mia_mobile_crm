const AuditLog = require('../models/AuditLog');

async function record({ req, actor, action, entityType, entityId, changes, metadata, session }) {
  const entry = {
    actor: actor?._id || actor || undefined, action, entityType, entityId, changes, metadata,
    ip: req?.ip, userAgent: req?.get?.('user-agent')
  };
  const [log] = await AuditLog.create([entry], session ? { session, ordered: true } : undefined);
  return log;
}
module.exports = { record };
