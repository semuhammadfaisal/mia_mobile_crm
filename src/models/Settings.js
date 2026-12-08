const mongoose = require('mongoose');

const paymentMethodSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 50 },
  enabled: { type: Boolean, default: true }
}, { _id: true });

const settingsSchema = new mongoose.Schema({
  singletonKey: { type: String, default: 'business', unique: true, immutable: true },
  shopName: { type: String, required: true, trim: true, maxlength: 120, default: 'My Mobile Shop' },
  logoPath: { type: String, default: '' },
  phone: { type: String, trim: true, maxlength: 30, default: '' },
  email: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
  address: { type: String, trim: true, maxlength: 500, default: '' },
  currency: {
    code: { type: String, default: 'PKR', uppercase: true, trim: true, minlength: 3, maxlength: 3 },
    symbol: { type: String, default: 'Rs.', trim: true, maxlength: 10 },
    decimals: { type: Number, default: 2, min: 0, max: 4 }
  },
  exchangeRate: {
    myrToPkr: { type: Number, min: 0, default: 0 },
    source: { type: String, default: '', maxlength: 80 },
    updatedAt: Date,
    nextUpdateAt: Date
  },
  invoice: {
    prefix: { type: String, default: 'INV-', trim: true, maxlength: 12 },
    nextNumber: { type: Number, default: 1, min: 1 },
    padding: { type: Number, default: 6, min: 3, max: 12 },
    footer: { type: String, default: 'Thank you for your business.', trim: true, maxlength: 500 }
  },
  paymentMethods: { type: [paymentMethodSchema], default: () => [{ name: 'Cash' }, { name: 'Card' }, { name: 'Bank Transfer' }] },
  discount: {
    enabled: { type: Boolean, default: true },
    maximumPercent: { type: Number, default: 10, min: 0, max: 100 },
    approvalAbovePercent: { type: Number, default: 5, min: 0, max: 100 }
  },
  tax: { enabled: { type: Boolean, default: false }, name: { type: String, default: 'Sales Tax', maxlength: 40 }, rate: { type: Number, default: 0, min: 0, max: 100 } },
  lowStockThreshold: { type: Number, default: 5, min: 0, max: 100000 },
  timezone: { type: String, default: 'Asia/Karachi', maxlength: 80 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

module.exports = mongoose.model('Settings', settingsSchema);
