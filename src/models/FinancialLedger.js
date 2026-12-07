const mongoose = require('mongoose');

const financialLedgerSchema = new mongoose.Schema({
  account: { type: String, required: true, enum: ['sales_revenue', 'customer_receivable', 'customer_collection', 'supplier_payable', 'supplier_payment', 'sales_return', 'refund', 'expense', 'inventory_cost', 'cogs'], index: true },
  direction: { type: String, required: true, enum: ['debit', 'credit'] },
  amountMinor: { type: Number, required: true, min: 0 },
  sourceType: { type: String, required: true, enum: ['Sale', 'CustomerPayment', 'ReturnCase', 'Expense', 'Purchase', 'SupplierPayment', 'WarrantyCase'], index: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  reference: { type: String, trim: true, maxlength: 120, default: '' },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', index: true },
  occurredAt: { type: Date, required: true, default: Date.now, index: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  notes: { type: String, trim: true, maxlength: 500, default: '' }
}, { timestamps: { createdAt: true, updatedAt: false } });

financialLedgerSchema.index({ account: 1, occurredAt: -1 });
financialLedgerSchema.index({ sourceType: 1, sourceId: 1, account: 1 });

module.exports = mongoose.model('FinancialLedger', financialLedgerSchema);