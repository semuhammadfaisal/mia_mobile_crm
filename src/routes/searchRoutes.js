const router = require('express').Router();
const c = require('../controllers/reportController');
const { requireAuth } = require('../middleware/auth');
const ah = require('../utils/asyncHandler');
router.get('/', ah(c.globalSearch));
module.exports = router;