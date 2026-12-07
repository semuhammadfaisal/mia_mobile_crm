const router = require('express').Router();
const c = require('../controllers/expenseController');
const v = require('../validators/phase3Validators');
const validate = require('../middleware/validation');
const authorize = require('../middleware/authorize');
const ah = require('../utils/asyncHandler');
const { body } = require('express-validator');

router.get('/', authorize('expenses.view'), ah(c.index));
router.get('/categories', authorize('expenses.manage'), ah(c.categories));
router.post('/categories', authorize('expenses.manage'), v.expenseCategory, validate({ redirect: () => '/expenses/categories' }), ah(c.createCategory));
router.put('/categories/:id', authorize('expenses.manage'), ah(c.updateCategory));
router.get('/new', authorize('expenses.create'), ah(c.showCreate));
router.post('/', authorize('expenses.create'), v.expense, validate({ redirect: () => '/expenses/new' }), ah(c.create));
router.get('/:id/edit', authorize('expenses.edit'), ah(c.showEdit));
router.put('/:id', authorize('expenses.edit'), v.expenseUpdate, validate({ redirect: (req) => `/expenses/${req.params.id}/edit` }), ah(c.update));
router.post('/:id/reverse', authorize('expenses.manage'), body('reason').trim().isLength({ min: 3, max: 500 }), validate({ redirect: () => '/expenses' }), ah(c.reverse));
module.exports = router;