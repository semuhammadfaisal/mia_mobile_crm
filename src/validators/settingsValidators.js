const { body } = require('express-validator');
const timezones = ['Asia/Karachi', 'UTC', 'Asia/Dubai', 'Asia/Riyadh'];
const update = [
  body('shopName').trim().isLength({ min: 2, max: 120 }).withMessage('Shop name must be 2–120 characters'),
  body('phone').trim().isLength({ max: 30 }), body('email').optional({ checkFalsy: true }).trim().isEmail().normalizeEmail(),
  body('address').trim().isLength({ max: 500 }), body('currencyCode').trim().isLength({ min: 3, max: 3 }).toUpperCase(),
  body('currencySymbol').trim().isLength({ min: 1, max: 10 }), body('currencyDecimals').toInt().isInt({ min: 0, max: 4 }),
  body('invoicePrefix').trim().isLength({ max: 12 }), body('invoicePadding').toInt().isInt({ min: 3, max: 12 }),
  body('invoiceFooter').trim().isLength({ max: 500 }), body('timezone').isIn(timezones).withMessage('Select a supported timezone'),
  body('lowStockThreshold').toInt().isInt({ min: 0, max: 100000 }),
  body('discountEnabled').customSanitizer((value) => Array.isArray(value) ? value.includes('true') : value === 'true').isBoolean(), body('maximumDiscountPercent').toFloat().isFloat({ min: 0, max: 100 }),
  body('discountApprovalPercent').toFloat().isFloat({ min: 0, max: 100 }), body('taxEnabled').customSanitizer((value) => Array.isArray(value) ? value.includes('true') : value === 'true').isBoolean(),
  body('taxName').trim().isLength({ max: 40 }), body('taxRate').toFloat().isFloat({ min: 0, max: 100 }),
  body('paymentMethods').customSanitizer((value) => Array.isArray(value) ? value : [value]).isArray({ min: 1 }).withMessage('Add at least one payment method')
];
module.exports = { update, timezones };
