const mongoose = require('mongoose');
const supplierTransactionSchema = new mongoose.Schema({
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
  type: { type: String, required: true, enum: ['opening_balance', 'purchase', 'payment', 'purchase_reversal'] },
  debitMinor: { type: Number, min: 0, default: 0 }, creditMinor: { type: Number, min: 0, default: 0 },
  resultingBalanceMinor: { type: Number, required: true, min: 0 },
  purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', index: true },
  reference: { type: String, trim: true, maxlength: 100, default: '' },
  notes: { type: String, trim: true, maxlength: 500, default: '' },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: { createdAt: true, updatedAt: false } });
supplierTransactionSchema.index({ supplier: 1, createdAt: -1 });
module.exports = mongoose.model('SupplierTransaction', supplierTransactionSchema);
