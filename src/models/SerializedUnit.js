const mongoose = require('mongoose');
const serializedUnitSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  imei1: { type: String, trim: true, uppercase: true },
  imei2: { type: String, trim: true, uppercase: true },
  serialNumber: { type: String, trim: true, uppercase: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', index: true },
  purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', index: true },
  acquisitionCostMinor: { type: Number, required: true, min: 0, select: false },
  status: { type: String, required: true, enum: ['in_stock', 'sold', 'returned', 'under_warranty', 'damaged', 'unavailable'], default: 'in_stock', index: true },
  sale: { type: mongoose.Schema.Types.ObjectId }, customer: { type: mongoose.Schema.Types.ObjectId },
  warrantyReference: { type: mongoose.Schema.Types.ObjectId }, returnReference: { type: mongoose.Schema.Types.ObjectId },
  history: [{ status: String, at: { type: Date, default: Date.now }, actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, reason: String, sourceType: String, sourceId: mongoose.Schema.Types.ObjectId }]
}, { timestamps: true, optimisticConcurrency: true });
serializedUnitSchema.index({ imei1: 1 }, { unique: true, sparse: true });
serializedUnitSchema.index({ imei2: 1 }, { unique: true, sparse: true });
serializedUnitSchema.index({ serialNumber: 1 }, { unique: true, sparse: true });
serializedUnitSchema.index({ product: 1, status: 1 });
module.exports = mongoose.model('SerializedUnit', serializedUnitSchema);
