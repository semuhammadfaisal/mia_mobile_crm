const { DateTime } = require('luxon');
const DEFAULT_TIMEZONE = 'Asia/Karachi';

function now(timezone = DEFAULT_TIMEZONE) { return DateTime.now().setZone(timezone); }
function formatDate(value, timezone = DEFAULT_TIMEZONE, format = 'dd LLL yyyy') {
  return DateTime.fromJSDate(new Date(value)).setZone(timezone).toFormat(format);
}
function toUtc(value, timezone = DEFAULT_TIMEZONE) { return DateTime.fromISO(value, { zone: timezone }).toUTC().toJSDate(); }

module.exports = { DEFAULT_TIMEZONE, now, formatDate, toUtc };
