const mongoose = require('mongoose');

const returnLineSchema = new mongoose.Schema({
  saleLine: { type: mongoose.Schema.Types.ObjectId, required: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productName: { type: String, required: true },
  sku: { type: String, required: true },
  isSerialized: { type: Boolean, default: false },
  serializedUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'SerializedUnit' },
  quantity: { type: Number, required: true, min: 1 },
  unitPriceMinor: { type: Number, required: true, min: 0 },
  unitCostMinor: { type: Number, required: true, min: 0 },
  refundMinor: { type: Number, required: true, min: 0, default: 0 },
  condition: { type: String, enum: ['sellable', 'damaged', 'defective', 'warranty_hold'], required: true },
  resolution: { type: String, enum: ['refund', 'replacement', 'refund_and_replacement', 'store_credit', 'rejected'], required: true },
  restock: { type: Boolean, default: false },
  replacementProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  replacementSerializedUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'SerializedUnit' },
  notes: { type: String, trim: true, maxlength: 500, default: '' }
}, { _id: true });

const returnCaseSchema = new mongoose.Schema({
  returnNumber: { type: String, required: true, unique: true, index: true },
  sale: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
  isWalkIn: { type: Boolean, default: false },
  customerSnapshot: { name: String, phone: String, address: String },
  returnDate: { type: Date, required: true, default: Date.now, index: true },
  reason: { type: String, trim: true, maxlength: 1000, default: '' },
  lines: { type: [returnLineSchema], validate: [(v) => v.length > 0, 'Add at least one return line'] },
  totalRefundMinor: { type: Number, required: true, min: 0, default: 0 },
  status: { type: String, enum: ['open', 'approved', 'completed', 'rejected', 'cancelled'], default: 'completed', index: true },
  refundMethod: { type: String, trim: true, maxlength: 60, default: '' },
  notes: { type: String, trim: true, maxlength: 2000, default: '' },
  resolvedAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, optimisticConcurrency: true });

returnCaseSchema.index({ sale: 1, createdAt: -1 });

module.exports = mongoose.model('ReturnCase', returnCaseSchema);