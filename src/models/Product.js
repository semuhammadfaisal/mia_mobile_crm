const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 160, index: true },
  sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 60, unique: true },
  productType: { type: String, required: true, enum: ['new_phone', 'used_phone', 'accessory'], index: true },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', required: true },
  brand: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData' },
  model: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData' },
  variant: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData' },
  condition: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData' },
  storage: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData' },
  color: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData' },
  unit: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', required: true },
  purchaseCostMinor: { type: Number, required: true, min: 0, default: 0, select: false },
  sellingPriceMinor: { type: Number, required: true, min: 0, default: 0 },
  averageCostMinor: { type: Number, required: true, min: 0, default: 0, select: false },
  stockQuantity: { type: Number, required: true, min: 0, default: 0 },
  lowStockThreshold: { type: Number, required: true, min: 0, default: 5 },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  isActive: { type: Boolean, default: true, index: true },
  isSerialized: { type: Boolean, default: false, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, optimisticConcurrency: true });
productSchema.index({ category: 1, brand: 1, isActive: 1 });
productSchema.index({ stockQuantity: 1, lowStockThreshold: 1 });
module.exports = mongoose.model('Product', productSchema);
