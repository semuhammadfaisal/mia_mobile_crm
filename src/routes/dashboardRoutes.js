const router = require('express').Router();
const controller = require('../controllers/dashboardController');
const authorize = require('../middleware/authorize');
const ah = require('../utils/asyncHandler');
router.get('/', authorize('dashboard.view'), ah(controller.index));
router.get('/charts/:type', authorize('dashboard.view'), ah(controller.chart));
module.exports = router;