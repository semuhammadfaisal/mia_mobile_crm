const { body, param } = require('express-validator');
const passwordRule = body('password').isLength({ min: 12, max: 128 }).withMessage('Password must be 12–128 characters').matches(/[a-z]/).withMessage('Include a lowercase letter').matches(/[A-Z]/).withMessage('Include an uppercase letter').matches(/\d/).withMessage('Include a number').matches(/[^A-Za-z0-9]/).withMessage('Include a symbol');
const fields = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2–100 characters'),
  body('email').trim().isEmail().normalizeEmail().withMessage('Enter a valid email address'),
  body('role').isMongoId().withMessage('Select a valid role'),
  body('isActive').customSanitizer((value) => Array.isArray(value) ? value.includes('true') : value === 'true').isBoolean()
];
const create = [...fields, passwordRule];
const update = [param('id').isMongoId(), ...fields];
const resetPassword = [param('id').isMongoId(), passwordRule];
module.exports = { create, update, resetPassword };
