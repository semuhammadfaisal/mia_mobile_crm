const { DateTime } = require('luxon');
const ZONE = 'Asia/Karachi';

function rangeFromQuery(query = {}) {
  const preset = String(query.range || 'this_month');
  const now = DateTime.now().setZone(ZONE);
  let start;
  let end = now.endOf('day');
  switch (preset) {
    case 'today': start = now.startOf('day'); break;
    case 'yesterday': start = now.minus({ days: 1 }).startOf('day'); end = now.minus({ days: 1 }).endOf('day'); break;
    case 'this_week': start = now.startOf('week'); break;
    case 'this_month': start = now.startOf('month'); break;
    case 'last_month': start = now.minus({ months: 1 }).startOf('month'); end = now.minus({ months: 1 }).endOf('month'); break;
    case 'this_year': start = now.startOf('year'); break;
    case 'custom':
      start = query.from ? DateTime.fromISO(String(query.from), { zone: ZONE }).startOf('day') : now.startOf('month');
      end = query.to ? DateTime.fromISO(String(query.to), { zone: ZONE }).endOf('day') : now.endOf('day');
      break;
    default: start = now.startOf('month');
  }
  if (!start.isValid) start = now.startOf('month');
  if (!end.isValid) end = now.endOf('day');
  if (end < start) { const t = start; start = end.startOf('day'); end = t.endOf('day'); }
  return { preset, start: start.toJSDate(), end: end.toJSDate(), startISO: start.toISODate(), endISO: end.toISODate(), label: `${start.toFormat('dd LLL yyyy')} - ${end.toFormat('dd LLL yyyy')}` };
}

function previousRange(range) {
  const start = DateTime.fromJSDate(range.start).setZone(ZONE);
  const end = DateTime.fromJSDate(range.end).setZone(ZONE);
  const diffMs = end.toMillis() - start.toMillis();
  const prevEnd = start.minus({ milliseconds: 1 }).endOf('day');
  const prevStart = DateTime.fromMillis(prevEnd.toMillis() - diffMs).setZone(ZONE).startOf('day');
  return { start: prevStart.toJSDate(), end: prevEnd.toJSDate() };
}

function matchDate(field, range) {
  return { [field]: { $gte: range.start, $lte: range.end } };
}

module.exports = { rangeFromQuery, previousRange, matchDate, ZONE };