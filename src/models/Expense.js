const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  expenseNumber: { type: String, required: true, unique: true, index: true },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'ExpenseCategory', required: true, index: true },
  categoryName: { type: String, required: true, trim: true },
  amountMinor: { type: Number, required: true, min: 1 },
  expenseDate: { type: Date, required: true, default: Date.now, index: true },
  paymentMethod: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  reference: { type: String, trim: true, maxlength: 120, default: '' },
  status: { type: String, enum: ['posted', 'reversed'], default: 'posted', index: true },
  reversedAt: Date,
  reversedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reversalReason: { type: String, trim: true, maxlength: 500, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, optimisticConcurrency: true });

expenseSchema.index({ expenseDate: -1, category: 1 });

module.exports = mongoose.model('Expense', expenseSchema);