const mongoose = require('mongoose');

const TYPES = ['category', 'brand', 'model', 'variant', 'condition', 'storage', 'color', 'unit'];
const masterDataSchema = new mongoose.Schema({
  type: { type: String, required: true, enum: TYPES, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  code: { type: String, trim: true, uppercase: true, maxlength: 30, default: '' },
  parent: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
  description: { type: String, trim: true, maxlength: 300, default: '' },
  isActive: { type: Boolean, default: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
masterDataSchema.index({ type: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
masterDataSchema.index({ type: 1, isActive: 1, name: 1 });
module.exports = mongoose.model('MasterData', masterDataSchema);
module.exports.TYPES = TYPES;
