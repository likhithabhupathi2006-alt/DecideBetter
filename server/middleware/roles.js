// Role-based access control: requireRole('admin') after protect.
exports.requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ message: 'You do not have access to this area.' });

// Cheap CSRF defence for cookie auth: state-changing requests must carry a custom header, which browsers
// only allow after a CORS preflight, so a forged form on another site cannot send it.
exports.csrfGuard = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.headers['x-requested-with'] === 'fetch') return next();
  res.status(403).json({ message: 'Blocked: missing X-Requested-With header.' });
};
