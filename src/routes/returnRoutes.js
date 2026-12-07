const router = require('express').Router();
const c = require('../controllers/returnController');
const authorize = require('../middleware/authorize');
const ah = require('../utils/asyncHandler');
router.get('/', authorize('sales.view'), ah(c.index));
router.get('/new', authorize('sales.refund'), ah(c.showCreate));
router.post('/', authorize('sales.refund'), ah(c.create));
router.get('/:id', authorize('sales.view'), ah(c.show));
module.exports = router;