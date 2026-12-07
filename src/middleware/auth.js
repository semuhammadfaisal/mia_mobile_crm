const User = require('../models/User');

async function loadCurrentUser(req, res, next) {
  try {
    res.locals.currentUser = null;
    if (!req.session?.user?.id) return next();
    const user = await User.findById(req.session.user.id).select('+sessionVersion').populate('role');
    if (!user || !user.isActive || !user.role?.isActive || user.sessionVersion !== req.session.user.sessionVersion) {
      return req.session.destroy(() => next());
    }
    req.user = user;
    res.locals.currentUser = user;
    res.locals.can = (permission) => user.role.permissions.includes(permission);
    next();
  } catch (error) { next(error); }
}

function requireAuth(req, res, next) {
  if (req.user) return next();
  if (req.accepts('html')) return res.redirect(`/login?returnTo=${encodeURIComponent(req.originalUrl)}`);
  return res.status(401).json({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });
}

function requireGuest(req, res, next) { return req.user ? res.redirect('/dashboard') : next(); }
module.exports = { loadCurrentUser, requireAuth, requireGuest };
