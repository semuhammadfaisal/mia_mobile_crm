const { body } = require('express-validator');
const login = [
  body('email').trim().isEmail().normalizeEmail().withMessage('Enter a valid email address'),
  body('password').isString().notEmpty().withMessage('Password is required'),
  body('code').optional({ checkFalsy: true }).trim().matches(/^\d{6}$/).withMessage('Authenticator code must contain 6 digits')
];
module.exports = { login };
