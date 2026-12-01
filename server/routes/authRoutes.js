const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const protect = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const s = require('../validation/schemas');
const c = require('../controllers/authController');

// 429 Too Many Requests after too many attempts from one IP. Protects login and the email endpoints from abuse.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: Number(process.env.AUTH_RATE_LIMIT) || 30, standardHeaders: true, legacyHeaders: false,
  message: { message: 'Too many attempts. Please wait a few minutes and try again.' },
});

router.post('/register', limiter, validate(s.register), c.register);
router.post('/login', limiter, validate(s.login), c.login);
router.get('/me', protect, c.me);
router.post('/logout', c.logout);
router.post('/verify-email', limiter, validate(s.verify), c.verifyEmail);
router.post('/resend-verification', protect, limiter, c.resendVerification);
router.post('/forgot-password', limiter, validate(s.forgot), c.forgotPassword);
router.post('/reset-password', limiter, validate(s.reset), c.resetPassword);

module.exports = router;
