const mongoose = require('mongoose');

const saleLineSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productName: { type: String, required: true },
  sku: { type: String, required: true },
  isSerialized: { type: Boolean, default: false },
  serializedUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'SerializedUnit' },
  imei1: { type: String, trim: true, default: '' },
  imei2: { type: String, trim: true, default: '' },
  serialNumber: { type: String, trim: true, default: '' },
  quantity: { type: Number, required: true, min: 1 },
  unitPriceMinor: { type: Number, required: true, min: 0 },
  discountMinor: { type: Number, required: true, min: 0, default: 0 },
  taxMinor: { type: Number, required: true, min: 0, default: 0 },
  lineTotalMinor: { type: Number, required: true, min: 0 },
  unitCostMinor: { type: Number, required: true, min: 0, default: 0 },
  lineCostMinor: { type: Number, required: true, min: 0, default: 0 },
  returnedQuantity: { type: Number, required: true, min: 0, default: 0 }
}, { _id: true });

const saleSchema = new mongoose.Schema({
  invoiceNumber: { type: String, required: true, unique: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
  isWalkIn: { type: Boolean, default: false },
  customerSnapshot: {
    name: { type: String, default: 'Walk-in Customer' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' }
  },
  saleDate: { type: Date, required: true, default: Date.now, index: true },
  dueDate: { type: Date },
  lines: { type: [saleLineSchema], validate: [(v) => v.length > 0, 'Add at least one sale line'] },
  subtotalMinor: { type: Number, required: true, min: 0 },
  discountMinor: { type: Number, required: true, min: 0, default: 0 },
  taxMinor: { type: Number, required: true, min: 0, default: 0 },
  totalMinor: { type: Number, required: true, min: 0 },
  costOfGoodsSoldMinor: { type: Number, required: true, min: 0, default: 0 },
  paidMinor: { type: Number, required: true, min: 0, default: 0 },
  outstandingMinor: { type: Number, required: true, min: 0, default: 0 },
  paymentStatus: { type: String, enum: ['unpaid', 'partial', 'paid', 'refunded', 'partial_refund'], default: 'unpaid', index: true },
  paymentMethod: { type: String, trim: true, maxlength: 60, default: '' },
  status: { type: String, enum: ['draft', 'confirmed', 'cancelled', 'returned', 'partially_returned'], default: 'draft', index: true },
  notes: { type: String, trim: true, maxlength: 2000, default: '' },
  confirmedAt: Date, confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cancelledAt: Date, cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, cancellationReason: { type: String, maxlength: 500 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, optimisticConcurrency: true });

saleSchema.index({ customer: 1, saleDate: -1 });
saleSchema.index({ status: 1, saleDate: -1 });

module.exports = mongoose.model('Sale', saleSchema);