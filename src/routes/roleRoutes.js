const router = require('express').Router();
const controller = require('../controllers/roleController');
const authorize = require('../middleware/authorize');
const asyncHandler = require('../utils/asyncHandler');
const validators = require('../validators/roleValidators');
const validate = require('../middleware/validation');
router.get('/', authorize('roles.view'), asyncHandler(controller.index));
router.put('/:id', authorize('roles.manage'), validators.update, validate({ redirect: () => '/roles' }), asyncHandler(controller.update));
module.exports = router;
