const mongoose = require('mongoose');

const MODULES = [
  'repairs', 'shifts', 'installments', 'trade_ins', 'branches', 'backups',
  'notifications', 'barcodes', 'quotations', 'purchase_orders', 'reordering',
  'stocktakes', 'loyalty', 'commissions', 'accounting', 'payments_gateway',
  'online_orders', 'offline_sync'
];

const operationsRecordSchema = new mongoose.Schema({
  module: { type: String, enum: MODULES, required: true, index: true },
  reference: { type: String, required: true, unique: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  status: { type: String, required: true, trim: true, maxlength: 40, default: 'draft', index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', index: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', index: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  branchCode: { type: String, trim: true, uppercase: true, maxlength: 30, default: '', index: true },
  amountMinor: { type: Number, min: 0, default: 0 },
  paidMinor: { type: Number, min: 0, default: 0 },
  dueDate: { type: Date, index: true },
  scheduledAt: { type: Date, index: true },
  details: { type: mongoose.Schema.Types.Mixed, default: {} },
  notes: { type: String, trim: true, maxlength: 4000, default: '' },
  history: [{
    status: { type: String, required: true },
    note: { type: String, maxlength: 500, default: '' },
    at: { type: Date, default: Date.now },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, optimisticConcurrency: true });

operationsRecordSchema.index({ module: 1, status: 1, createdAt: -1 });
operationsRecordSchema.index({ module: 1, dueDate: 1 });

module.exports = mongoose.model('OperationsRecord', operationsRecordSchema);
module.exports.MODULES = MODULES;
