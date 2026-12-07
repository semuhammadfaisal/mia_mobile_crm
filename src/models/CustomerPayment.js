const mongoose = require('mongoose');

const allocationSchema = new mongoose.Schema({
  sale: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', required: true },
  amountMinor: { type: Number, required: true, min: 1 }
}, { _id: false });

const customerPaymentSchema = new mongoose.Schema({
  receiptNumber: { type: String, required: true, unique: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  amountMinor: { type: Number, required: true, min: 1 },
  paymentMethod: { type: String, required: true, trim: true, maxlength: 60 },
  paymentDate: { type: Date, required: true, default: Date.now, index: true },
  allocations: { type: [allocationSchema], default: [] },
  unallocatedMinor: { type: Number, required: true, min: 0, default: 0 },
  notes: { type: String, trim: true, maxlength: 1000, default: '' },
  status: { type: String, enum: ['posted', 'reversed'], default: 'posted', index: true },
  reversedAt: Date,
  reversedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reversalReason: { type: String, trim: true, maxlength: 500, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true, optimisticConcurrency: true });

customerPaymentSchema.index({ customer: 1, paymentDate: -1 });

module.exports = mongoose.model('CustomerPayment', customerPaymentSchema);