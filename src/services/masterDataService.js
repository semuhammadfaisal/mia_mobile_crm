const MasterData = require('../models/MasterData');
const AppError = require('../utils/AppError');
const { pagination, pageResult } = require('../utils/pagination');

async function list(query) {
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = {};
  if (query.type) filter.type = query.type;
  if (query.status === 'active') filter.isActive = true;
  if (query.status === 'inactive') filter.isActive = false;
  if (query.q) filter.name = { $regex: String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const [items, total] = await Promise.all([MasterData.find(filter).populate('parent', 'name type').sort({ type: 1, name: 1 }).skip(skip).limit(limit), MasterData.countDocuments(filter)]);
  return pageResult(items, total, page, limit);
}
async function options(activeOnly = true) {
  const filter = activeOnly ? { isActive: true } : {};
  const rows = await MasterData.find(filter).sort({ type: 1, name: 1 }).lean();
  return rows.reduce((groups, row) => { (groups[row.type] ||= []).push(row); return groups; }, {});
}
async function create(input, actor) {
  if (input.parent) {
    const parent = await MasterData.findById(input.parent);
    if (!parent) throw new AppError('Parent record not found', 400, 'INVALID_PARENT');
  }
  try { return await MasterData.create({ ...input, createdBy: actor._id }); }
  catch (error) { if (error.code === 11000) throw new AppError('A record with this name already exists in this group', 409, 'MASTER_DATA_EXISTS'); throw error; }
}
async function update(id, input, actor) {
  const item = await MasterData.findById(id);
  if (!item) throw new AppError('Master data record not found', 404, 'MASTER_DATA_NOT_FOUND');
  Object.assign(item, input, { updatedBy: actor._id });
  try { return await item.save(); } catch (error) { if (error.code === 11000) throw new AppError('A record with this name already exists in this group', 409, 'MASTER_DATA_EXISTS'); throw error; }
}
module.exports = { list, options, create, update };
