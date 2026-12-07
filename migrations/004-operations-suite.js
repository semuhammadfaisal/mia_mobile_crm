const Role = require('../src/models/Role');

module.exports = {
  id: '004-operations-suite',
  async up() {
    const permissions = ['operations.view','operations.create','operations.edit','operations.approve','operations.cancel','operations.export','operations.manage','audit.view'];
    await Role.updateOne({ key: 'owner' }, { $addToSet: { permissions: { $each: permissions } } });
    await Role.updateOne({ key: 'manager' }, { $addToSet: { permissions: { $each: permissions } } });
    await Role.updateOne({ key: 'cashier' }, { $addToSet: { permissions: { $each: ['operations.view','operations.create','operations.edit'] } } });
    await Role.updateOne({ key: 'inventory' }, { $addToSet: { permissions: { $each: ['operations.view','operations.create','operations.edit'] } } });
  },
  async down() { throw new Error('Operations suite migration is forward-only'); }
};
