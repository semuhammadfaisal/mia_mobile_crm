const Settings = require('../models/Settings');
const auditService = require('./auditService');

async function getSettings() {
  return Settings.findOneAndUpdate({ singletonKey: 'business' }, { $setOnInsert: { singletonKey: 'business' } }, { upsert: true, new: true, setDefaultsOnInsert: true });
}

async function updateSettings(input, actor, req) {
  const settings = await getSettings();
  const allowed = ['shopName', 'phone', 'email', 'address', 'timezone', 'lowStockThreshold'];
  for (const key of allowed) if (input[key] !== undefined) settings[key] = input[key];
  settings.currency = { code: input.currencyCode, symbol: input.currencySymbol, decimals: input.currencyDecimals };
  settings.invoice = { prefix: input.invoicePrefix, nextNumber: settings.invoice.nextNumber, padding: input.invoicePadding, footer: input.invoiceFooter };
  settings.discount = { enabled: input.discountEnabled, maximumPercent: input.maximumDiscountPercent, approvalAbovePercent: input.discountApprovalPercent };
  settings.tax = { enabled: input.taxEnabled, name: input.taxName, rate: input.taxRate };
  if (Array.isArray(input.paymentMethods)) settings.paymentMethods = input.paymentMethods.filter(Boolean).map((name) => ({ name: name.trim(), enabled: true }));
  if (input.logoPath !== undefined) settings.logoPath = input.logoPath;
  settings.updatedBy = actor._id;
  await settings.save();
  await auditService.record({ req, actor, action: 'settings.update', entityType: 'Settings', entityId: settings._id });
  return settings;
}
module.exports = { getSettings, updateSettings };
