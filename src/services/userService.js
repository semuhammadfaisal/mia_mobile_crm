const User = require('../models/User');
const Role = require('../models/Role');
const AppError = require('../utils/AppError');
const { pagination, pageResult } = require('../utils/pagination');
const auditService = require('./auditService');

async function listUsers(query) {
  const { page, limit, skip } = pagination(query);
  const filter = {};
  if (query.q) filter.$or = ['name', 'email'].map((field) => ({ [field]: { $regex: String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }));
  if (query.status === 'active') filter.isActive = true;
  if (query.status === 'inactive') filter.isActive = false;
  const [items, total] = await Promise.all([
    User.find(filter).populate('role', 'name key').sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter)
  ]);
  return pageResult(items, total, page, limit);
}

async function createUser(input, actor, req) {
  const role = await Role.findOne({ _id: input.role, isActive: true });
  if (!role) throw new AppError('Select a valid active role', 400, 'INVALID_ROLE');
  if (await User.exists({ email: input.email.toLowerCase() })) throw new AppError('A user with this email already exists', 409, 'EMAIL_EXISTS');
  const user = new User({ name: input.name, email: input.email, role: role._id, isActive: input.isActive !== false, createdBy: actor._id });
  await user.setPassword(input.password);
  await user.save();
  await auditService.record({ req, actor, action: 'user.create', entityType: 'User', entityId: user._id, changes: { name: user.name, email: user.email, role: role.key } });
  return user;
}

async function updateUser(id, input, actor, req) {
  const user = await User.findById(id);
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  if (String(user._id) === String(actor._id) && input.isActive === false) throw new AppError('You cannot deactivate your own account', 400, 'SELF_DEACTIVATION');
  if (input.email && input.email.toLowerCase() !== user.email && await User.exists({ email: input.email.toLowerCase(), _id: { $ne: id } })) throw new AppError('A user with this email already exists', 409, 'EMAIL_EXISTS');
  if (input.role && !await Role.exists({ _id: input.role, isActive: true })) throw new AppError('Select a valid active role', 400, 'INVALID_ROLE');
  const before = { name: user.name, email: user.email, role: String(user.role), isActive: user.isActive };
  Object.assign(user, { name: input.name ?? user.name, email: input.email ?? user.email, role: input.role ?? user.role, isActive: input.isActive ?? user.isActive, updatedBy: actor._id });
  if (input.isActive === false || (input.role && String(input.role) !== String(before.role))) user.sessionVersion += 1;
  await user.save();
  await auditService.record({ req, actor, action: 'user.update', entityType: 'User', entityId: user._id, changes: { before, after: { name: user.name, email: user.email, role: String(user.role), isActive: user.isActive } } });
  return user;
}

async function resetPassword(id, password, actor, req) {
  const user = await User.findById(id).select('+passwordHash +sessionVersion');
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  await user.setPassword(password);
  user.sessionVersion += 1;
  user.updatedBy = actor._id;
  await user.save();
  await auditService.record({ req, actor, action: 'user.password_reset', entityType: 'User', entityId: user._id });
}

module.exports = { listUsers, createUser, updateUser, resetPassword };
