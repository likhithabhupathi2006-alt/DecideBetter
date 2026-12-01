const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendMail, verifyEmailMessage, resetPasswordMessage } = require('../utils/mailer');

const sign = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role || 'user', emailVerified: !!u.emailVerified, createdAt: u.createdAt });
const prod = () => process.env.NODE_ENV === 'production';
// httpOnly: JavaScript (and so any XSS) cannot read it. sameSite=none + secure is needed when the API and the site live on different domains.
const cookieOpts = () => ({ httpOnly: true, secure: prod(), sameSite: prod() ? 'none' : 'lax', path: '/' });
const setSession = (res, id) => res.cookie('db_token', sign(id), { ...cookieOpts(), maxAge: 7 * 24 * 3600 * 1000 });
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const appUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].replace(/\/$/, '');
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('hex');

async function sendVerification(user) {
  const token = newToken();
  user.verifyTokenHash = sha(token);
  user.verifyTokenExpires = new Date(Date.now() + 24 * 3600 * 1000);
  await user.save();
  await sendMail({ to: user.email, ...verifyEmailMessage(user.name, `${appUrl()}/verify-email?token=${token}`) });
}

// Records the visit and reports how many days it has been since the previous one.
async function touchSession(user) {
  const now = new Date();
  const prev = user.lastActiveAt;
  const gapDays = prev ? Math.floor((now - prev) / 86400000) : 0;
  if (!prev || now - prev > 30 * 60 * 1000) await User.updateOne({ _id: user._id }, { lastActiveAt: now });
  return gapDays;
}

exports.register = async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!name) return res.status(400).json({ message: 'Name is required.' });
  if (!emailOk(email)) return res.status(400).json({ message: 'Enter a valid email address.' });
  if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters.' });
  if (await User.findOne({ email })) return res.status(409).json({ message: 'An account with this email already exists.' });

  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10), lastActiveAt: new Date() });
  try { await sendVerification(user); } catch (e) { console.error('Could not send verification email:', e.message); }
  setSession(res, user._id);
  res.status(201).json({ user: publicUser(user), gapDays: 0 });
};

exports.login = async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ message: 'Email or password is incorrect.' });
  }
  const gapDays = await touchSession(user);
  setSession(res, user._id);
  res.json({ user: publicUser(user), gapDays });
};

exports.me = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(401).json({ message: 'Account not found.' });
  const gapDays = await touchSession(user);
  res.json({ user: publicUser(user), gapDays });
};

exports.logout = (req, res) => { res.clearCookie('db_token', cookieOpts()); res.json({ message: 'Logged out.' }); };

exports.verifyEmail = async (req, res) => {
  const token = String(req.body.token || '');
  const user = token && await User.findOne({ verifyTokenHash: sha(token), verifyTokenExpires: { $gt: new Date() } });
  if (!user) return res.status(400).json({ message: 'This verification link is invalid or has expired. Request a new one from your dashboard.' });
  user.emailVerified = true;
  user.verifyTokenHash = undefined;
  user.verifyTokenExpires = undefined;
  await user.save();
  res.json({ message: 'Email verified. You can now create shareable reports.', user: publicUser(user) });
};

exports.resendVerification = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (user.emailVerified) return res.status(400).json({ message: 'Your email is already verified.' });
  await sendVerification(user);
  res.json({ message: 'Verification email sent. Check your inbox (and spam folder).' });
};

exports.forgotPassword = async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const generic = { message: 'If an account exists for that email, a reset link is on its way.' };
  const user = emailOk(email) && await User.findOne({ email });
  if (user) {
    const token = newToken();
    user.resetTokenHash = sha(token);
    user.resetTokenExpires = new Date(Date.now() + 3600 * 1000);
    await user.save();
    try { await sendMail({ to: user.email, ...resetPasswordMessage(user.name, `${appUrl()}/reset-password?token=${token}`) }); }
    catch (e) { console.error('Could not send reset email:', e.message); }
  }
  res.json(generic); // same answer whether or not the account exists
};

exports.resetPassword = async (req, res) => {
  const token = String(req.body.token || '');
  const password = String(req.body.password || '');
  if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters.' });
  const user = token && await User.findOne({ resetTokenHash: sha(token), resetTokenExpires: { $gt: new Date() } });
  if (!user) return res.status(400).json({ message: 'This reset link is invalid or has expired. Ask for a new one.' });
  user.passwordHash = await bcrypt.hash(password, 10);
  user.passwordChangedAt = new Date();
  user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined;
  user.emailVerified = true; // they just proved they own this inbox
  await user.save();
  res.json({ message: 'Password updated. Log in with your new password.' });
};
