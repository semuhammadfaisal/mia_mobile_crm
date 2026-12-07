const Counter = require('../models/Counter');

async function nextNumber(key, { prefix = '', padding = 6, session } = {}) {
  const counter = await Counter.findOneAndUpdate(
    { key }, { $inc: { sequence: 1 } }, { new: true, upsert: true, setDefaultsOnInsert: true, session }
  );
  return `${prefix}${String(counter.sequence).padStart(padding, '0')}`;
}
module.exports = { nextNumber };
