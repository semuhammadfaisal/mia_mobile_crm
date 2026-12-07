const { RESOURCES, ACTIONS, EXTRA_PERMISSIONS } = require('../src/constants/permissions');

module.exports = {
  id: '003-phase3-pos-finance',
  async up() {
    const Role = require('../src/models/Role');
    const all = [...RESOURCES.flatMap((resource) => ACTIONS.map((action) => `${resource}.${action}`)), ...EXTRA_PERMISSIONS];
    const managerExcluded = ['users.manage', 'roles.manage', 'settings.manage'];
    await Role.updateOne({ key: 'owner' }, { $addToSet: { permissions: { $each: all } } });
    await Role.updateOne({ key: 'manager' }, { $addToSet: { permissions: { $each: all.filter((p) => !managerExcluded.includes(p)) } } });
    await Role.updateOne({ key: 'cashier' }, { $addToSet: { permissions: { $each: ['sales.edit', 'customers.edit'] } } });
  },
  async down() { throw new Error('Phase 3 migration is forward-only'); }
};