const Role = require('../models/Role');
const { RESOURCES, ACTIONS, EXTRA_PERMISSIONS } = require('../constants/permissions');
const roleService = require('../services/roleService');

async function index(req, res) {
  const roles = await Role.find().sort({ isSystem: -1, name: 1 });
  res.render('roles/index', { title: 'Roles & permissions', breadcrumbs: [{ label: 'Administration' }, { label: 'Roles & permissions' }], roles, RESOURCES, ACTIONS, EXTRA_PERMISSIONS });
}
async function update(req, res) {
  await roleService.updateRole(req.params.id, req.validated);
  req.flash('success', 'Role permissions updated.'); res.redirect('/roles');
}
module.exports = { index, update };
