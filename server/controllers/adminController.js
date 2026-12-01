const mongoose = require('mongoose');
const User = require('../models/User');
const Decision = require('../models/Decision');
const Report = require('../models/Report');
const cache = require('../utils/cache');
const { runReviewReminders } = require('../jobs/reminders');

const byMonth = { $dateToString: { format: '%Y-%m', date: '$createdAt' } };
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const last12 = (rows) => rows.slice(-12).map((r) => ({ month: r._id, count: r.count }));

// Platform-wide numbers built with MongoDB aggregation pipelines. Aggregates only: admins never see decision content.
exports.stats = async (req, res) => {
  const { value, hit } = await cache.wrap('admin:stats', 60, async () => {
    const real = { isDemo: { $ne: true } };
    const [users, verified, decisions, reports, byCategory, byStatus, perMonth, signups, topCriteria, outcome] = await Promise.all([
      User.countDocuments(), User.countDocuments({ emailVerified: true }), Decision.countDocuments(real), Report.countDocuments(),
      Decision.aggregate([{ $match: real }, { $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      Decision.aggregate([{ $match: real }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Decision.aggregate([{ $match: real }, { $group: { _id: byMonth, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      User.aggregate([{ $group: { _id: byMonth, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      Decision.aggregate([{ $match: real }, { $unwind: '$criteria' },
        { $group: { _id: { $toLower: { $trim: { input: '$criteria.name' } } }, count: { $sum: 1 }, avgWeight: { $avg: '$criteria.weight' } } },
        { $sort: { count: -1 } }, { $limit: 8 }]),
      Decision.aggregate([{ $match: { ...real, status: 'reviewed', 'outcome.rating': { $ne: null } } }, { $group: { _id: null, avg: { $avg: '$outcome.rating' }, n: { $sum: 1 } } }]),
    ]);
    const status = Object.fromEntries(byStatus.map((s) => [s._id, s.count]));
    return {
      totals: { users, verifiedUsers: verified, decisions, reports, reflectionRate: decisions ? Math.round(((status.reviewed || 0) / decisions) * 100) : 0, avgOutcome: outcome[0] ? Math.round(outcome[0].avg * 10) / 10 : null },
      byCategory: byCategory.map((c) => ({ name: c._id, value: c.count })),
      funnel: ['draft', 'decided', 'reviewed'].map((k) => ({ name: k, value: status[k] || 0 })),
      decisionsPerMonth: last12(perMonth),
      signupsPerMonth: last12(signups),
      topCriteria: topCriteria.map((c) => ({ name: c._id, count: c.count, avgWeight: Math.round(c.avgWeight) })),
    };
  });
  res.set('X-Cache', hit ? 'HIT' : 'MISS');
  res.json({ stats: value });
};

exports.users = async (req, res) => {
  const { page, limit, q } = req.query;
  const rx = q && new RegExp(escapeRe(q), 'i');
  const filter = rx ? { $or: [{ name: rx }, { email: rx }] } : {};
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select('name email role emailVerified createdAt lastActiveAt').lean(),
    User.countDocuments(filter),
  ]);
  const counts = await Decision.aggregate([
    { $match: { userId: { $in: users.map((u) => u._id) }, isDemo: { $ne: true } } },
    { $group: { _id: '$userId', n: { $sum: 1 } } },
  ]);
  const map = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json({ users: users.map((u) => ({ ...u, decisions: map[String(u._id)] || 0 })), page, pages: Math.max(1, Math.ceil(total / limit)), total });
};

exports.deleteUser = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'User not found.' });
  if (req.params.id === req.user.id) return res.status(400).json({ message: 'You cannot delete your own account here.' });
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found.' });
  if (user.role === 'admin') return res.status(400).json({ message: 'Admin accounts cannot be deleted here.' });
  await Promise.all([Decision.deleteMany({ userId: user._id }), Report.deleteMany({ userId: user._id }), user.deleteOne()]);
  await cache.invalidateUser(String(user._id));
  res.json({ message: 'User and their data were deleted.' });
};

exports.cacheInfo = async (req, res) => res.json({ cache: await cache.info() });
exports.runReminders = async (req, res) => res.json({ result: await runReviewReminders() });
