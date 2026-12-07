const mongoose = require('mongoose');
const stockMovementSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  serializedUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'SerializedUnit', index: true },
  movementType: { type: String, required: true, enum: ['purchase', 'purchase_reversal', 'opening', 'adjustment_in', 'adjustment_out', 'damaged', 'sale', 'sale_return', 'warranty_out', 'warranty_in'], index: true },
  quantityChange: { type: Number, required: true }, previousQuantity: { type: Number, required: true, min: 0 }, resultingQuantity: { type: Number, required: true, min: 0 },
  sourceType: { type: String, required: true, enum: ['Purchase', 'StockAdjustment', 'Sale', 'Return', 'Warranty'] },
  sourceId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  unitCostMinor: { type: Number, min: 0, select: false },
  responsibleUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  reason: { type: String, trim: true, maxlength: 500, default: '' }
}, { timestamps: { createdAt: true, updatedAt: false } });
stockMovementSchema.index({ product: 1, createdAt: -1 });
stockMovementSchema.index({ sourceType: 1, sourceId: 1 });
module.exports = mongoose.model('StockMovement', stockMovementSchema);
