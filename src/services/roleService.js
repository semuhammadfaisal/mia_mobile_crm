const Role = require('../models/Role');
const { ROLE_TEMPLATES } = require('../constants/permissions');
const AppError = require('../utils/AppError');

async function seedDefaultRoles(session) {
  const operations = Object.entries(ROLE_TEMPLATES).map(([key, role]) => ({
    updateOne: {
      filter: { key },
      update: { $setOnInsert: { key, name: role.name, permissions: role.permissions, isSystem: role.system, isActive: true } },
      upsert: true
    }
  }));
  await Role.bulkWrite(operations, session ? { session, ordered: true } : undefined);
  return Role.find({ key: { $in: Object.keys(ROLE_TEMPLATES) } }).session(session || null);
}

async function updateRole(id, input) {
  const role = await Role.findById(id);
  if (!role) throw new AppError('Role not found', 404, 'ROLE_NOT_FOUND');
  if (role.isSystem && input.isActive === false) throw new AppError('System roles cannot be deactivated', 400, 'SYSTEM_ROLE');
  if (input.name) role.name = input.name;
  if (input.description !== undefined) role.description = input.description;
  if (Array.isArray(input.permissions)) role.permissions = [...new Set(input.permissions)];
  if (typeof input.isActive === 'boolean') role.isActive = input.isActive;
  return role.save();
}

module.exports = { seedDefaultRoles, updateRole };
