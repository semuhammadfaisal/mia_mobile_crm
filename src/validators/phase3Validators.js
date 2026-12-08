const { body, param } = require('express-validator');
const { toMinorUnits } = require('../utils/money');
const money = (field) => body(field).customSanitizer((v) => toMinorUnits(v || 0)).isInt({ min: 0 });
const bool = (field) => body(field).customSanitizer((v) => Array.isArray(v) ? v.includes('true') : v === 'true' || v === true).isBoolean();

const customerCreate = [
  body('name').trim().isLength({ min: 2, max: 150 }),
  body('phone').optional().trim().isLength({ max: 30 }),
  body('address').optional().trim().isLength({ max: 500 }),
  body('notes').optional().trim().isLength({ max: 2000 }),
  money('openingBalance'),
  bool('isActive')
];
const customerUpdate = [param('id').isMongoId(), body('name').trim().isLength({ min: 2, max: 150 }), body('phone').optional().trim().isLength({ max: 30 }), body('address').optional().trim().isLength({ max: 500 }), body('notes').optional().trim().isLength({ max: 2000 }), bool('isActive')];

const sale = [
  body('currency').isIn(['PKR', 'MYR']),
  body('myrToPkrRate').toFloat().isFloat({ min: 0.000001, max: 1000000 }),
  body('customer').optional({ checkFalsy: true }).isMongoId(),
  body('isWalkIn').customSanitizer((v) => v === 'true' || v === true).isBoolean(),
  body('saleDate').optional({ checkFalsy: true }).isISO8601().toDate(),
  body('dueDate').optional({ checkFalsy: true }).isISO8601().toDate(),
  money('discount'),
  money('paid'),
  body('paymentMethod').optional().trim().isLength({ max: 60 }),
  body('notes').optional().trim().isLength({ max: 2000 }),
  body('product').customSanitizer((v) => Array.isArray(v) ? v : [v]).isArray({ min: 1 }),
  body('quantity').customSanitizer((v) => Array.isArray(v) ? v : [v]).isArray({ min: 1 }),
  body('unitPrice').customSanitizer((v) => Array.isArray(v) ? v : [v]).isArray({ min: 1 }),
  body('lineDiscount').customSanitizer((v) => Array.isArray(v) ? v : v === undefined ? [] : [v]),
  body('serializedUnit').customSanitizer((v) => Array.isArray(v) ? v : v === undefined ? [] : [v])
];

const payment = [
  body('customer').isMongoId(),
  money('amount'),
  body('paymentMethod').trim().isLength({ min: 1, max: 60 }),
  body('paymentDate').optional({ checkFalsy: true }).isISO8601().toDate(),
  body('notes').optional().trim().isLength({ max: 1000 }),
  body('allocations').optional().isArray(),
  body('allocations.*.sale').optional().isMongoId(),
  body('allocations.*.amount').optional().customSanitizer((v) => toMinorUnits(v || 0)).isInt({ min: 0 })
];

const expenseCategory = [body('name').trim().isLength({ min: 2, max: 100 }), body('description').optional().trim().isLength({ max: 300 }), bool('isActive')];
const expense = [body('category').isMongoId(), money('amount'), body('expenseDate').isISO8601().toDate(), body('paymentMethod').trim().isLength({ min: 1, max: 60 }), body('description').optional().trim().isLength({ max: 1000 }), body('reference').optional().trim().isLength({ max: 120 })];
const expenseUpdate = [param('id').isMongoId(), ...expense];

const reversal = [param('id').isMongoId(), body('reason').trim().isLength({ min: 3, max: 500 })];

module.exports = { customerCreate, customerUpdate, sale, payment, expenseCategory, expense, expenseUpdate, reversal };
