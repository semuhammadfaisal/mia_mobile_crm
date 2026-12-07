function pagination(query, defaults = {}) {
  const page = Math.max(1, Number.parseInt(query.page || '1', 10));
  const limit = Math.min(defaults.maxLimit || 100, Math.max(1, Number.parseInt(query.limit || `${defaults.limit || 20}`, 10)));
  return { page, limit, skip: (page - 1) * limit };
}
function pageResult(items, total, page, limit) {
  return { items, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), hasPrev: page > 1, hasNext: page * limit < total } };
}
module.exports = { pagination, pageResult };
