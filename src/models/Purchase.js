const mongoose = require('mongoose');
const identifierSchema = new mongoose.Schema({ imei1: { type: String, trim: true }, imei2: { type: String, trim: true }, serialNumber: { type: String, trim: true }, acquisitionCostMinor: { type: Number, min: 0 } }, { _id: false });
const lineSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productName: { type: String, required: true }, sku: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1 }, unitCostMinor: { type: Number, required: true, min: 0 },
  originalUnitCostMinor: { type: Number, min: 0, default: 0 }, originalLineTotalMinor: { type: Number, min: 0, default: 0 },
  lineTotalMinor: { type: Number, required: true, min: 0 }, identifiers: { type: [identifierSchema], default: [] }
}, { _id: true });
const purchaseSchema = new mongoose.Schema({
  purchaseNumber: { type: String, required: true, unique: true, index: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
  supplierInvoiceReference: { type: String, trim: true, maxlength: 100, default: '' },
  purchaseDate: { type: Date, required: true, default: Date.now, index: true },
  currency: { type: String, enum: ['PKR', 'MYR'], default: 'PKR', index: true },
  myrToPkrRate: { type: Number, min: 0, default: 0 },
  lines: { type: [lineSchema], validate: [(value) => value.length > 0, 'Add at least one purchase line'] },
  subtotalMinor: { type: Number, required: true, min: 0 }, discountMinor: { type: Number, min: 0, default: 0 },
  additionalCostMinor: { type: Number, min: 0, default: 0 }, totalMinor: { type: Number, required: true, min: 0 },
  paidMinor: { type: Number, min: 0, default: 0 }, outstandingMinor: { type: Number, min: 0, default: 0 },
  originalSubtotalMinor: { type: Number, min: 0, default: 0 }, originalDiscountMinor: { type: Number, min: 0, default: 0 },
  originalAdditionalCostMinor: { type: Number, min: 0, default: 0 }, originalTotalMinor: { type: Number, min: 0, default: 0 },
  originalPaidMinor: { type: Number, min: 0, default: 0 }, originalOutstandingMinor: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ['draft', 'confirmed', 'cancelled'], default: 'draft', index: true },
  notes: { type: String, trim: true, maxlength: 2000, default: '' },
  confirmedAt: Date, confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cancelledAt: Date, cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, cancellationReason: { type: String, maxlength: 500 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, optimisticConcurrency: true });
purchaseSchema.index({ supplier: 1, purchaseDate: -1 });
purchaseSchema.index({ supplier: 1, supplierInvoiceReference: 1 }, { unique: true, partialFilterExpression: { supplierInvoiceReference: { $type: 'string', $gt: '' } } });
module.exports = mongoose.model('Purchase', purchaseSchema);
