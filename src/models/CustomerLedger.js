const mongoose = require('mongoose');

const customerLedgerSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  type: { type: String, required: true, enum: ['opening', 'sale', 'payment', 'payment_reversal', 'return', 'refund', 'adjustment'], index: true },
  debitMinor: { type: Number, min: 0, default: 0 },
  creditMinor: { type: Number, min: 0, default: 0 },
  resultingBalanceMinor: { type: Number, required: true },
  sale: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', index: true },
  payment: { type: mongoose.Schema.Types.ObjectId, ref: 'CustomerPayment', index: true },
  returnCase: { type: mongoose.Schema.Types.ObjectId, ref: 'ReturnCase', index: true },
  reference: { type: String, trim: true, maxlength: 120, default: '' },
  notes: { type: String, trim: true, maxlength: 500, default: '' },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: { createdAt: true, updatedAt: false } });

customerLedgerSchema.index({ customer: 1, createdAt: -1 });

module.exports = mongoose.model('CustomerLedger', customerLedgerSchema);