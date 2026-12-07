const crypto = require('crypto');

function csrfProtection(req, res, next) {
  if (!req.session) return next(new Error('Session middleware must precede CSRF middleware'));
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  res.locals.csrfToken = req.session.csrfToken;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const token = req.body?._csrf || req.get('x-csrf-token');
  const expected = req.session.csrfToken;
  const valid = typeof token === 'string' && token.length === expected.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
  if (valid) return next();
  const error = new Error('Your form session expired. Refresh the page and try again.');
  error.statusCode = 403; error.code = 'INVALID_CSRF'; error.isOperational = true;
  return next(error);
}
module.exports = csrfProtection;
