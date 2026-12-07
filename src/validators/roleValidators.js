const { body, param } = require('express-validator');
const { RESOURCES, ACTIONS } = require('../constants/permissions');
const allowed = new Set(RESOURCES.flatMap((resource) => ACTIONS.map((action) => `${resource}.${action}`)));

const update = [
  param('id').isMongoId().withMessage('Invalid role'),
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Role name must be 2–80 characters'),
  body('description').trim().isLength({ max: 300 }).withMessage('Description is too long'),
  body('permissions').customSanitizer((value) => value === undefined ? [] : Array.isArray(value) ? value : [value])
    .custom((permissions) => permissions.every((permission) => allowed.has(permission))).withMessage('One or more permissions are invalid')
];
module.exports = { update };
