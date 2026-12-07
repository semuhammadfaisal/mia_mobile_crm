const Role = require('../src/models/Role');
const { RESOURCES, ACTIONS } = require('../src/constants/permissions');

module.exports = {
  id: '002-phase2-inventory',
  async up() {
    const all = RESOURCES.flatMap((resource) => ACTIONS.map((action) => `${resource}.${action}`));
    await Role.updateOne({ key: 'owner' }, { $addToSet: { permissions: { $each: all } } });
    await Role.updateOne({ key: 'manager' }, { $addToSet: { permissions: { $each: all.filter((p) => !['users.manage','roles.manage','settings.manage'].includes(p)) } } });
    await Role.updateOne({ key: 'inventory' }, { $addToSet: { permissions: { $each: ['purchases.view','purchases.create','purchases.edit','suppliers.create','suppliers.edit'] } } });
  },
  async down() { throw new Error('Phase 2 inventory migration is forward-only'); }
};
