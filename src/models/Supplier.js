const mongoose = require('mongoose');
const supplierSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 150, index: true },
  contactPerson: { type: String, trim: true, maxlength: 100, default: '' },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
  address: { type: String, trim: true, maxlength: 500, default: '' },
  notes: { type: String, trim: true, maxlength: 2000, default: '' },
  openingBalanceMinor: { type: Number, min: 0, default: 0, select: false },
  payableBalanceMinor: { type: Number, min: 0, default: 0, select: false },
  isActive: { type: Boolean, default: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, optimisticConcurrency: true });
supplierSchema.index({ phone: 1 }, { unique: true });
module.exports = mongoose.model('Supplier', supplierSchema);
