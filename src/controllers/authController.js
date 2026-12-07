const authService = require('../services/authService');

function showLogin(req, res) {
  res.render('auth/login', { layout: 'layouts/auth', title: 'Sign in', values: { email: '' }, errors: [], returnTo: req.query.returnTo || '/dashboard' });
}

async function login(req, res) {
  const user = await authService.authenticate(req.validated.email, req.validated.password, req, req.validated.code);
  await authService.establishSession(req, user);
  const returnTo = req.body.returnTo?.startsWith('/') && !req.body.returnTo.startsWith('//') ? req.body.returnTo : '/dashboard';
  res.redirect(returnTo);
}

async function logout(req, res) {
  await authService.destroySession(req);
  res.clearCookie('mshop.sid');
  res.redirect('/login');
}
module.exports = { showLogin, login, logout };
