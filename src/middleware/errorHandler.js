const logger = require('../config/logger');

function notFound(req, res, next) {
  const error = new Error('The requested page could not be found');
  error.statusCode = 404; error.code = 'NOT_FOUND'; error.isOperational = true; next(error);
}

function errorHandler(error, req, res, next) { // eslint-disable-line no-unused-vars
  const status = error.statusCode || (error.name === 'ValidationError' ? 422 : 500);
  const message = status >= 500 ? 'Something went wrong. Please try again.' : error.message;
  if (status >= 500) logger.error({ err: error, requestId: req.id }, 'Unhandled request error');
  else logger.warn({ code: error.code, message: error.message, requestId: req.id }, 'Request rejected');
  if (res.headersSent) return next(error);
  if (req.accepts('html')) return res.status(status).render('errors/error', { layout: req.user ? 'layouts/main' : 'layouts/auth', title: `${status} Error`, status, message, requestId: req.id });
  return res.status(status).json({ success: false, error: { code: error.code || 'INTERNAL_ERROR', message } });
}
module.exports = { notFound, errorHandler };
