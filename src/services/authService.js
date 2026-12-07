const User = require('../models/User');
const AppError = require('../utils/AppError');
const auditService = require('./auditService');
const twoFactor = require('./twoFactorService');

async function authenticate(email, password, req, code) {
  const user = await User.findOne({ email: String(email).trim().toLowerCase() })
    .select('+passwordHash +sessionVersion +twoFactorSecret').populate('role');
  const valid = user && await user.verifyPassword(password);
  if (!valid) {
    await auditService.record({ req, action: 'auth.login_failed', entityType: 'User', entityId: user?._id, metadata: { email: String(email).trim().toLowerCase() } });
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }
  if (!user.isActive || !user.role?.isActive) throw new AppError('This account is inactive', 403, 'ACCOUNT_INACTIVE');
  if (user.twoFactorEnabled && (!code || !twoFactor.verify(twoFactor.decrypt(user.twoFactorSecret), code))) {
    await auditService.record({ req, actor: user, action: 'auth.2fa_failed', entityType: 'User', entityId: user._id });
    throw new AppError('Enter a valid authenticator code', 401, 'INVALID_TWO_FACTOR_CODE');
  }
  user.lastLoginAt = new Date();
  await user.save();
  await auditService.record({ req, actor: user, action: 'auth.login', entityType: 'User', entityId: user._id });
  return user;
}

function establishSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.user = { id: user.id, sessionVersion: user.sessionVersion };
      req.session.save((saveError) => saveError ? reject(saveError) : resolve());
    });
  });
}

function destroySession(req) {
  return new Promise((resolve, reject) => req.session.destroy((error) => error ? reject(error) : resolve()));
}

module.exports = { authenticate, establishSession, destroySession };
