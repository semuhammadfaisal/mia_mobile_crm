const mongoose = require('mongoose');

const warrantyCaseSchema = new mongoose.Schema({
  caseNumber: { type: String, required: true, unique: true, index: true },
  sale: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', required: true, index: true },
  saleLine: { type: mongoose.Schema.Types.ObjectId },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
  customerSnapshot: { name: String, phone: String, address: String },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  serializedUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'SerializedUnit', index: true },
  issueDescription: { type: String, required: true, trim: true, maxlength: 2000 },
  status: { type: String, enum: ['open', 'under_review', 'sent_for_repair', 'replaced', 'refunded', 'rejected', 'closed'], default: 'open', index: true },
  resolution: { type: String, enum: ['pending', 'repair', 'replacement', 'refund', 'rejected'], default: 'pending' },
  resolutionNotes: { type: String, trim: true, maxlength: 2000, default: '' },
  refundMinor: { type: Number, min: 0, default: 0 },
  refundMethod: { type: String, trim: true, maxlength: 60, default: '' },
  replacementProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  replacementSerializedUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'SerializedUnit' },
  receivedDate: { type: Date, default: Date.now },
  resolvedDate: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, optimisticConcurrency: true });

warrantyCaseSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('WarrantyCase', warrantyCaseSchema);