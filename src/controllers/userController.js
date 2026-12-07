const User = require('../models/User');
const Role = require('../models/Role');
const userService = require('../services/userService');
const twoFactorService = require('../services/twoFactorService');
const auditService = require('../services/auditService');
const AppError = require('../utils/AppError');

async function index(req, res) {
  const result = await userService.listUsers(req.query);
  res.render('users/index', { title: 'Users', breadcrumbs: [{ label: 'Administration' }, { label: 'Users' }], ...result, query: req.query });
}
async function showCreate(req, res) {
  const roles = await Role.find({ isActive: true }).sort('name');
  res.render('users/form', { title: 'New user', breadcrumbs: [{ label: 'Users', url: '/users' }, { label: 'New user' }], user: null, roles, errors: [], values: {} });
}
async function create(req, res) { await userService.createUser(req.validated, req.user, req); req.flash('success', 'User created successfully.'); res.redirect('/users'); }
async function showEdit(req, res) {
  const [user, roles] = await Promise.all([User.findById(req.params.id), Role.find({ isActive: true }).sort('name')]);
  if (!user) { const error = new Error('User not found'); error.statusCode = 404; throw error; }
  res.render('users/form', { title: 'Edit user', breadcrumbs: [{ label: 'Users', url: '/users' }, { label: user.name }], user, roles, errors: [], values: user.toObject() });
}
async function update(req, res) { await userService.updateUser(req.params.id, req.validated, req.user, req); req.flash('success', 'User updated successfully.'); res.redirect('/users'); }
async function resetPassword(req, res) { await userService.resetPassword(req.params.id, req.validated.password, req.user, req); req.flash('success', 'Password reset. Existing sessions were signed out.'); res.redirect(`/users/${req.params.id}/edit`); }
async function twoFactor(req, res) { const user = await User.findById(req.user.id).select('+twoFactorSecret'); if (!user.twoFactorEnabled && !req.session.pendingTwoFactorSecret) req.session.pendingTwoFactorSecret = twoFactorService.generateSecret(); const secret = user.twoFactorEnabled ? '' : req.session.pendingTwoFactorSecret; res.render('users/two-factor', { title: 'Two-factor authentication', breadcrumbs: [{ label: 'Security' }, { label: 'Two-factor authentication' }], enabled: user.twoFactorEnabled, secret, otpUri: secret ? twoFactorService.uri(secret, user.email) : '' }); }
async function enableTwoFactor(req, res) { const secret = req.session.pendingTwoFactorSecret; if (!secret || !twoFactorService.verify(secret, req.body.code)) throw new AppError('Invalid authenticator code', 422, 'INVALID_TWO_FACTOR_CODE'); const user = await User.findById(req.user.id).select('+twoFactorSecret'); user.twoFactorSecret = twoFactorService.encrypt(secret); user.twoFactorEnabled = true; await user.save(); delete req.session.pendingTwoFactorSecret; await auditService.record({ req, actor: user, action: 'auth.2fa_enabled', entityType: 'User', entityId: user._id }); req.flash('success', 'Two-factor authentication enabled.'); res.redirect('/users/security/two-factor'); }
async function disableTwoFactor(req, res) { const user = await User.findById(req.user.id).select('+twoFactorSecret'); if (!user.twoFactorEnabled || !twoFactorService.verify(twoFactorService.decrypt(user.twoFactorSecret), req.body.code)) throw new AppError('Invalid authenticator code', 422, 'INVALID_TWO_FACTOR_CODE'); user.twoFactorEnabled = false; user.twoFactorSecret = ''; await user.save(); await auditService.record({ req, actor: user, action: 'auth.2fa_disabled', entityType: 'User', entityId: user._id }); req.flash('success', 'Two-factor authentication disabled.'); res.redirect('/users/security/two-factor'); }
module.exports = { index, showCreate, create, showEdit, update, resetPassword, twoFactor, enableTwoFactor, disableTwoFactor };
