const mongoose = require('mongoose');
const Decision = require('../models/Decision');
const { rankOptions, weightTotal } = require('../utils/scoring');
const { afterWrite } = require('../utils/activity');
const { invalidateUser } = require('../utils/cache');
const { localDay, tzOffset } = require('../utils/time');

const CATEGORIES = ['career', 'education', 'personal', 'purchase', 'other'];
const isId = (v) => mongoose.isValidObjectId(v);
const keepOrNewId = (v) => (isId(v) ? new mongoose.Types.ObjectId(String(v)) : new mongoose.Types.ObjectId());
const strList = (arr) => (Array.isArray(arr) ? arr.map((s) => String(s).trim()).filter(Boolean).slice(0, 30) : []);

// Always scope by BOTH decision id and the logged-in user's id.
async function findOwned(req, res) {
  if (!isId(req.params.id)) { res.status(404).json({ message: 'Decision not found.' }); return null; }
  const decision = await Decision.findOne({ _id: req.params.id, userId: req.user.id });
  if (!decision) { res.status(404).json({ message: 'Decision not found.' }); return null; }
  return decision;
}

const present = (d) => {
  const obj = d.toJSON();
  obj.weightTotal = weightTotal(obj.criteria);
  obj.results = rankOptions(obj.options, obj.criteria);
  return obj;
};

// Validates + whitelists the editable fields. Returns { data, errors }.
function sanitize(body, existing) {
  const data = {};
  const errors = [];

  if ('title' in body) {
    const title = String(body.title || '').trim();
    if (!title) errors.push('Title is required.');
    data.title = title;
  }
  if ('description' in body) data.description = String(body.description || '').trim().slice(0, 2000);
  if ('category' in body) {
    if (!CATEGORIES.includes(body.category)) errors.push('Pick a valid category.');
    else data.category = body.category;
  }

  let criteria = existing ? existing.criteria.map((c) => ({ _id: c._id, name: c.name, weight: c.weight })) : [];
  if ('criteria' in body) {
    if (!Array.isArray(body.criteria) || body.criteria.length < 1) errors.push('Add at least one criterion.');
    else {
      criteria = body.criteria.map((c) => ({
        _id: keepOrNewId(c._id),
        name: String(c.name || '').trim(),
        weight: Number(c.weight),
      }));
      if (criteria.some((c) => !c.name)) errors.push('Every criterion needs a name.');
      if (criteria.some((c) => !Number.isFinite(c.weight) || c.weight < 0 || c.weight > 100))
        errors.push('Weights must be numbers between 0 and 100.');
    }
    data.criteria = criteria;
  }

  if ('options' in body) {
    if (!Array.isArray(body.options) || body.options.length < 2) errors.push('Add at least two options.');
    else {
      const ids = new Set(criteria.map((c) => String(c._id)));
      data.options = body.options.map((o) => {
        const ratings = (Array.isArray(o.ratings) ? o.ratings : [])
          .filter((r) => ids.has(String(r.criterionId)) && r.score !== '' && r.score != null)
          .map((r) => ({ criterionId: new mongoose.Types.ObjectId(String(r.criterionId)), score: Number(r.score) }));
        if (ratings.some((r) => !Number.isFinite(r.score) || r.score < 1 || r.score > 10))
          errors.push('Ratings must be between 1 and 10.');
        return { _id: keepOrNewId(o._id), name: String(o.name || '').trim(), pros: strList(o.pros), cons: strList(o.cons), ratings };
      });
      if (data.options.some((o) => !o.name)) errors.push('Every option needs a name.');
    }
  }
  return { data, errors: [...new Set(errors)] };
}

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Server-side search, filter, sort and pagination: GET /api/decisions?page=1&limit=9&q=&status=&category=&sort=
exports.list = async (req, res) => {
  const { page, limit, q, status, category, sort } = req.query;
  const base = { userId: new mongoose.Types.ObjectId(req.user.id) };
  if (category !== 'all') base.category = category;
  if (q) { const rx = new RegExp(escapeRe(q), 'i'); base.$or = [{ title: rx }, { 'options.name': rx }]; }
  const filter = status === 'all' ? base : { ...base, status };
  const order = sort === 'title' ? { title: 1 } : sort === 'oldest' ? { updatedAt: 1 } : { updatedAt: -1 };

  const [docs, total, grouped] = await Promise.all([
    Decision.find(filter).collation({ locale: 'en' }).sort(order).skip((page - 1) * limit).limit(limit),
    Decision.countDocuments(filter),
    Decision.aggregate([{ $match: base }, { $group: { _id: '$status', n: { $sum: 1 } } }]), // counts for the status chips
  ]);
  const counts = { all: 0, draft: 0, decided: 0, reviewed: 0 };
  grouped.forEach((g) => { counts[g._id] = g.n; counts.all += g.n; });
  res.json({ decisions: docs.map(present), page, pages: Math.max(1, Math.ceil(total / limit)), total, counts });
};

// Decisions whose review reminder date has arrived.
exports.due = async (req, res) => {
  const today = localDay(new Date(), tzOffset(req));
  const docs = await Decision.find({
    userId: req.user.id, status: 'decided',
    reviewOn: { $ne: null, $lte: new Date(`${today}T00:00:00.000Z`) },
  }).sort({ reviewOn: 1 }).limit(20);
  res.json({ decisions: docs.map(present) });
};

exports.create = async (req, res) => {
  const body = { description: '', category: 'other', ...req.body };
  const { data, errors } = sanitize(body, null);
  if (!('title' in data)) errors.push('Title is required.');
  if (!data.options) errors.push('Add at least two options.');
  if (!data.criteria) errors.push('Add at least one criterion.');
  if (errors.length) return res.status(400).json({ message: errors[0], errors });
  const decision = await Decision.create({ ...data, userId: req.user.id, status: 'draft' });
  await afterWrite(req);
  res.status(201).json({ decision: present(decision) });
};

exports.getOne = async (req, res) => {
  const decision = await findOwned(req, res);
  if (decision) res.json({ decision: present(decision) });
};

exports.update = async (req, res) => {
  const decision = await findOwned(req, res);
  if (!decision) return;
  const { data, errors } = sanitize(req.body, decision);
  if (errors.length) return res.status(400).json({ message: errors[0], errors });

  // If the chosen option was removed, clear the choice.
  if (data.options && decision.selectedOptionId &&
      !data.options.some((o) => String(o._id) === String(decision.selectedOptionId))) {
    data.selectedOptionId = null;
    data.status = 'draft';
  }
  decision.set(data);
  await decision.save();
  await afterWrite(req);
  res.json({ decision: present(decision) });
};

exports.remove = async (req, res) => {
  const decision = await findOwned(req, res);
  if (!decision) return;
  await decision.deleteOne();
  await invalidateUser(req.user.id);
  res.json({ message: 'Decision deleted.' });
};

exports.choose = async (req, res) => {
  const decision = await findOwned(req, res);
  if (!decision) return;
  const { selectedOptionId } = req.body;
  if (!decision.options.some((o) => String(o._id) === String(selectedOptionId)))
    return res.status(400).json({ message: 'Pick one of the options for this decision.' });
  if (weightTotal(decision.criteria) !== 100)
    return res.status(400).json({ message: 'Criterion weights must total 100 before you can choose.' });

  if ('reviewOn' in req.body) {
    if (!req.body.reviewOn) decision.reviewOn = null;
    else {
      const when = new Date(req.body.reviewOn);
      if (Number.isNaN(when.getTime())) return res.status(400).json({ message: 'Reminder date is not valid.' });
      decision.reviewOn = when;
    }
  }
  decision.selectedOptionId = selectedOptionId;
  decision.reasoning = String(req.body.reasoning || '').trim().slice(0, 3000);
  decision.assumptions = strList(req.body.assumptions);
  if (decision.status === 'draft') decision.status = 'decided';
  if (!decision.decidedAt) decision.decidedAt = new Date();
  await decision.save();
  await afterWrite(req);
  res.json({ decision: present(decision) });
};

exports.review = async (req, res) => {
  const decision = await findOwned(req, res);
  if (!decision) return;
  if (!decision.selectedOptionId)
    return res.status(400).json({ message: 'Record your choice before writing a reflection.' });
  const actualOutcome = String(req.body.actualOutcome || '').trim();
  if (!actualOutcome) return res.status(400).json({ message: 'Describe what actually happened.' });
  const date = req.body.reviewDate ? new Date(req.body.reviewDate) : new Date();
  if (Number.isNaN(date.getTime())) return res.status(400).json({ message: 'Review date is not valid.' });

  let rating = null;
  if (req.body.rating !== undefined && req.body.rating !== null && req.body.rating !== '') {
    rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ message: 'Outcome rating must be 1 to 5.' });
  }
  decision.outcome = {
    rating,
    reviewDate: date,
    actualOutcome: actualOutcome.slice(0, 3000),
    lessonsLearned: String(req.body.lessonsLearned || '').trim().slice(0, 3000),
  };
  decision.status = 'reviewed';
  decision.reviewedAt = new Date();
  await decision.save();
  await afterWrite(req);
  res.json({ decision: present(decision) });
};
