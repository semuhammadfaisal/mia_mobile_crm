const ACTIONS = ['view', 'create', 'edit', 'approve', 'cancel', 'export', 'manage'];
const RESOURCES = ['dashboard', 'users', 'roles', 'settings', 'sales', 'inventory', 'purchases', 'customers', 'suppliers', 'expenses', 'reports', 'audit', 'operations'];
const EXTRA_PERMISSIONS = ['sales.discount_override', 'sales.price_override', 'sales.refund', 'payments.reverse', 'reports.cost_profit'];

const PERMISSIONS = Object.freeze({
  ...Object.fromEntries(RESOURCES.flatMap((resource) => ACTIONS.map((action) => [`${resource}.${action}`.toUpperCase().replace('.', '_'), `${resource}.${action}`]))),
  SALES_DISCOUNT_OVERRIDE: 'sales.discount_override',
  SALES_PRICE_OVERRIDE: 'sales.price_override',
  SALES_REFUND: 'sales.refund',
  PAYMENTS_REVERSE: 'payments.reverse',
  REPORTS_COST_PROFIT: 'reports.cost_profit'
});

const ROLE_TEMPLATES = {
  owner: { name: 'Owner / Administrator', permissions: Object.values(PERMISSIONS), system: true },
  manager: {
    name: 'Manager', system: true,
    permissions: Object.values(PERMISSIONS).filter((p) => !['users.manage', 'roles.manage', 'settings.manage'].includes(p))
  },
  cashier: {
    name: 'Cashier / Sales Staff', system: true,
    permissions: ['dashboard.view', 'sales.view', 'sales.create', 'sales.edit', 'customers.view', 'customers.create', 'customers.edit']
  },
  inventory: {
    name: 'Inventory Staff', system: true,
    permissions: ['dashboard.view', 'inventory.view', 'inventory.create', 'inventory.edit', 'purchases.view', 'purchases.create', 'purchases.edit', 'suppliers.view', 'suppliers.create', 'suppliers.edit']
  }
};

module.exports = { ACTIONS, RESOURCES, EXTRA_PERMISSIONS, PERMISSIONS, ROLE_TEMPLATES };
