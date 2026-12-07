const router = require('express').Router();
const c = require('../controllers/customerController');
const v = require('../validators/phase3Validators');
const validate = require('../middleware/validation');
const authorize = require('../middleware/authorize');
const ah = require('../utils/asyncHandler');

router.get('/', authorize('customers.view'), ah(c.index));
router.get('/search', authorize('sales.view'), ah(c.search));
router.get('/new', authorize('customers.create'), ah(c.showCreate));
router.post('/', authorize('customers.create'), v.customerCreate, validate({ redirect: () => '/customers/new' }), ah(c.create));
router.get('/:id/edit', authorize('customers.edit'), ah(c.showEdit));
router.put('/:id', authorize('customers.edit'), v.customerUpdate, validate({ redirect: (req) => `/customers/${req.params.id}/edit` }), ah(c.update));
router.get('/:id', authorize('customers.view'), ah(c.show));
module.exports = router;