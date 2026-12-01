const crypto = require('crypto');
const mongoose = require('mongoose');
const Report = require('../models/Report');
const Decision = require('../models/Decision');
const User = require('../models/User');
const { computeAnalytics } = require('../utils/analytics');
const { tzOffset } = require('../utils/time');

const secret = () => process.env.REPORT_SECRET || process.env.JWT_SECRET;

// Key-sorted JSON so the same snapshot always produces the same bytes.
const stable = (v) => {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
};
const sign = (token, snapshot) => crypto.createHmac('sha256', secret()).update(stable({ token, snapshot })).digest('hex');
const safeEqual = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Aggregate numbers only. Titles, criteria names, reasoning and reflections are never included.
function buildSnapshot(a, { displayName, includeDetails }) {
  return {
    displayName,
    generatedAt: new Date().toISOString(),
    memberSince: a.memberSince,
    memberDays: a.memberDays,
    totals: a.totals,
    consistency: a.consistency,
    style: a.style,
    outcomes: a.outcomes,
    categoryMix: a.categoryMix,
    monthly: a.monthly,
    heatmap: a.heatmap,
    milestones: a.milestones.filter((m) => m.achieved).map(({ key, title, description, date }) => ({ key, title, description, date })),
    includeDetails,
    values: includeDetails ? a.values : [],
  };
}

exports.create = async (req, res) => {
  if (!req.user.emailVerified) return res.status(403).json({ message: 'Verify your email first. Reports are tied to a verified address.' });
  if ((await Report.countDocuments({ userId: req.user.id })) >= 10) return res.status(400).json({ message: 'You have 10 reports already. Delete one to make a new one.' });

  const [decisions, user] = await Promise.all([Decision.find({ userId: req.user.id }).lean(), User.findById(req.user.id).lean()]);
  const analytics = computeAnalytics({ decisions, user, tzOffset: tzOffset(req), includeDemo: false }); // sample data never goes in a report
  if (analytics.totals.decisions < 1) return res.status(400).json({ message: 'Make at least one real decision first. Sample data is not included in reports.' });

  const displayName = String(req.body.displayName || user.name).trim().slice(0, 60) || user.name;
  const includeDetails = !!req.body.includeDetails;
  const token = crypto.randomBytes(18).toString('base64url');
  const snapshot = JSON.parse(JSON.stringify(buildSnapshot(analytics, { displayName, includeDetails })));
  const report = await Report.create({ userId: req.user.id, token, displayName, includeDetails, snapshot, signature: sign(token, snapshot) });
  res.status(201).json({ report: listShape(report) });
};

const listShape = (r) => ({ id: r._id, token: r.token, displayName: r.displayName, includeDetails: r.includeDetails, views: r.views, createdAt: r.createdAt });

exports.list = async (req, res) => {
  const reports = await Report.find({ userId: req.user.id }).sort({ createdAt: -1 });
  res.json({ reports: reports.map(listShape) });
};

exports.remove = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Report not found.' });
  const r = await Report.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
  if (!r) return res.status(404).json({ message: 'Report not found.' });
  res.json({ message: 'Report link revoked.' });
};

// Public: anyone with the link. Re-computes the signature on every view.
exports.publicView = async (req, res) => {
  const r = await Report.findOneAndUpdate({ token: String(req.params.token) }, { $inc: { views: 1 } }, { new: true });
  if (!r) return res.status(404).json({ message: 'This report does not exist or the link was revoked.' });
  const valid = safeEqual(sign(r.token, r.snapshot), r.signature);
  res.json({ verified: valid, signature: r.signature.slice(0, 24).toUpperCase().match(/.{1,6}/g).join('-'), snapshot: r.snapshot });
};
