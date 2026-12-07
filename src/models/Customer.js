const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 150, index: true },
  phone: { type: String, trim: true, maxlength: 30, default: '', index: true },
  address: { type: String, trim: true, maxlength: 500, default: '' },
  notes: { type: String, trim: true, maxlength: 2000, default: '' },
  openingBalanceMinor: { type: Number, default: 0 },
  receivableBalanceMinor: { type: Number, required: true, default: 0, select: false },
  isWalkIn: { type: Boolean, default: false, index: true },
  isActive: { type: Boolean, default: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, optimisticConcurrency: true });

customerSchema.index({ name: 'text', phone: 'text' });
customerSchema.index({ isActive: 1, name: 1 });

module.exports = mongoose.model('Customer', customerSchema);