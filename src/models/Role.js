const mongoose = require('mongoose');
const { RESOURCES, ACTIONS } = require('../constants/permissions');

const validPermissions = RESOURCES.flatMap((r) => ACTIONS.map((a) => `${r}.${a}`));
const roleSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, trim: true, lowercase: true, match: /^[a-z][a-z0-9_-]{1,30}$/ },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 300, default: '' },
  permissions: [{ type: String, enum: validPermissions }],
  isSystem: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

roleSchema.index({ isActive: 1 });
module.exports = mongoose.model('Role', roleSchema);
