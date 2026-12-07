const mongoose = require('mongoose');
const stockAdjustmentSchema = new mongoose.Schema({
  adjustmentNumber: { type: String, required: true, unique: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  adjustmentType: { type: String, required: true, enum: ['opening', 'increase', 'decrease', 'damaged'] },
  quantity: { type: Number, required: true, min: 1 },
  unitCostMinor: { type: Number, min: 0, default: 0 },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  identifiers: [{ imei1: String, imei2: String, serialNumber: String }],
  serializedUnitIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'SerializedUnit' }],
  status: { type: String, enum: ['completed'], default: 'completed' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });
module.exports = mongoose.model('StockAdjustment', stockAdjustmentSchema);
