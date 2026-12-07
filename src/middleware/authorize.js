module.exports = (...permissions) => (req, res, next) => {
  const granted = req.user?.role?.permissions || [];
  if (permissions.every((permission) => granted.includes(permission))) return next();
  const error = new Error('You do not have permission to perform this action');
  error.statusCode = 403; error.code = 'FORBIDDEN'; error.isOperational = true;
  return next(error);
};
