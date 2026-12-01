const Decision = require('../models/Decision');
const User = require('../models/User');
const { sendMail, reviewReminderMessage } = require('../utils/mailer');

const DAY = 86400000;
const appUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].replace(/\/$/, '');

// Emails each verified user a digest of decisions whose review date has arrived. A decision is reminded at most
// once every 3 days, so nobody gets nagged daily. Runs on a schedule and can also be triggered by an admin.
async function runReviewReminders(now = new Date()) {
  const due = await Decision.find({
    status: 'decided', isDemo: { $ne: true },
    reviewOn: { $ne: null, $lte: now },
    $or: [{ lastReminderAt: null }, { lastReminderAt: { $lt: new Date(now - 3 * DAY) } }],
  }).select('userId title').lean();

  const byUser = new Map();
  due.forEach((d) => { const k = String(d.userId); byUser.set(k, [...(byUser.get(k) || []), d]); });
  const users = await User.find({ _id: { $in: [...byUser.keys()] }, emailVerified: true }).select('name email').lean();

  let emails = 0;
  for (const u of users) {
    const items = byUser.get(String(u._id));
    try {
      await sendMail({ to: u.email, ...reviewReminderMessage(u.name.split(' ')[0], items.map((i) => i.title), `${appUrl()}/dashboard`) });
      await Decision.updateMany({ _id: { $in: items.map((i) => i._id) } }, { lastReminderAt: now });
      emails += 1;
    } catch (e) { console.error(`Reminder email to ${u.email} failed:`, e.message); }
  }
  return { decisionsDue: due.length, users: users.length, emails };
}

// Expired verification and reset tokens have no use, so clear them out.
async function cleanupExpiredTokens(now = new Date()) {
  const a = await User.updateMany({ resetTokenExpires: { $lt: now } }, { $unset: { resetTokenHash: 1, resetTokenExpires: 1 } });
  const b = await User.updateMany({ verifyTokenExpires: { $lt: now } }, { $unset: { verifyTokenHash: 1, verifyTokenExpires: 1 } });
  return { cleaned: a.modifiedCount + b.modifiedCount };
}

module.exports = { runReviewReminders, cleanupExpiredTokens };
