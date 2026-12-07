const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const controller = require('../controllers/authController');
const validators = require('../validators/authValidators');
const validate = require('../middleware/validation');
const { requireGuest, requireAuth } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, skipSuccessfulRequests: true, message: 'Too many sign-in attempts. Try again in 15 minutes.' });
router.get('/login', requireGuest, controller.showLogin);
router.post('/login', requireGuest, loginLimiter, validators.login, validate({ view: 'auth/login' }), asyncHandler(controller.login));
router.post('/logout', requireAuth, asyncHandler(controller.logout));
module.exports = router;
