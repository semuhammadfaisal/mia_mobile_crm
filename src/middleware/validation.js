const { validationResult, matchedData } = require('express-validator');

function validate({ view, redirect } = {}) {
  return (req, res, next) => {
    const errors = validationResult(req);
    if (errors.isEmpty()) { req.validated = matchedData(req, { locations: ['body', 'params', 'query'] }); return next(); }
    const details = errors.array({ onlyFirstError: true });
    if (req.accepts('html') && view) {
      const authView = view.startsWith('auth/');
      return res.status(422).render(view, { layout: authView ? 'layouts/auth' : 'layouts/main', title: 'Validation error', errors: details, values: req.body, returnTo: req.body.returnTo || '/dashboard' });
    }
    if (req.accepts('html') && redirect) { req.flash('danger', details[0].msg); return res.redirect(redirect(req)); }
    return res.status(422).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Please correct the highlighted fields', details } });
  };
}
module.exports = validate;
