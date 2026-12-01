const jwt = require('jsonwebtoken');
const User = require('../models/User');

module.exports = async function protect(req, res, next) {
  const token = req.cookies?.db_token; // httpOnly cookie, never readable by JavaScript
  if (!token) return res.status(401).json({ message: 'Please log in to continue.' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
  }

  const user = await User.findById(payload.id).select('name role emailVerified passwordChangedAt');
  if (!user) return res.status(401).json({ message: 'Account not found.' });
  // A password reset signs out every older session.
  if (user.passwordChangedAt && (payload.iat + 1) * 1000 < user.passwordChangedAt.getTime()) {
    return res.status(401).json({ message: 'Your password changed. Please log in again.' });
  }
  req.user = { id: String(user._id), name: user.name, role: user.role, emailVerified: user.emailVerified };
  next();
};
