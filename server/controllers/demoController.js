const mongoose = require('mongoose');
const Decision = require('../models/Decision');
const { rankOptions } = require('../utils/scoring');
const { invalidateUser } = require('../utils/cache');

const DAY = 86400000;
const SETS = {
  career: [['Learning', 30], ['Pay', 20], ['Mentorship', 20], ['Location', 10], ['Career growth', 20]],
  education: [['Skill growth', 35], ['Cost', 20], ['Career impact', 30], ['Workload', 15]],
  purchase: [['Performance', 30], ['Battery', 20], ['Price', 30], ['Portability', 20]],
  personal: [['Happiness', 35], ['Cost', 20], ['Time', 20], ['Relationships', 25]],
};
// [days ago, category, title, options]
const PLAN = [
  [215, 'career', 'Which internship should I accept?', ['AI startup', 'Big IT company', 'Research lab']],
  [190, 'education', 'Which online course should I take?', ['Deep learning course', 'Full-stack bootcamp', 'Data structures course']],
  [165, 'purchase', 'Which laptop should I buy?', ['UltraBook 14', 'Gaming Pro 16', 'Balanced 15']],
  [142, 'personal', 'Gym membership or home workouts?', ['Gym', 'Home workouts', 'Outdoor running']],
  [120, 'career', 'Freelance projects or a part-time job?', ['Freelancing', 'Part-time job', 'Neither']],
  [101, 'education', 'Which final-year project domain?', ['Healthcare AI', 'Web platform', 'IoT system']],
  [84, 'purchase', 'Phone upgrade now or wait?', ['Upgrade now', 'Wait six months']],
  [66, 'career', 'Which skill should I learn next?', ['Cloud', 'Data engineering', 'Cybersecurity']],
  [49, 'personal', 'Where should I go for the holiday?', ['Goa', 'Manali', 'Stay home']],
  [34, 'education', "Master's abroad or in India?", ['Abroad', 'India']],
  [23, 'purchase', 'Which monitor for my desk?', ['27 inch 4K', '24 inch 1080p', 'Ultrawide']],
  [13, 'career', 'Take the team leadership role?', ['Take the lead', 'Stay a contributor']],
  [7, 'personal', 'Move to a new city or stay?', ['Move', 'Stay']],
  [2, 'career', 'Startup or big company after graduation?', ['Startup', 'Big company']],
];

function rng(seed) { // small deterministic generator so the sample journal looks the same every time
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

exports.seed = async (req, res) => {
  if (await Decision.exists({ userId: req.user.id, isDemo: true })) return res.status(409).json({ message: 'Sample data is already loaded.' });
  const rand = rng(7);
  const now = Date.now();

  for (const [daysAgo, category, title, names] of PLAN) {
    const createdAt = new Date(now - daysAgo * DAY);
    const criteria = SETS[category].map(([name, weight]) => ({ _id: new mongoose.Types.ObjectId(), name, weight }));
    const isDraft = daysAgo <= 2;
    const options = names.map((name) => ({
      _id: new mongoose.Types.ObjectId(), name, pros: [], cons: [],
      ratings: criteria.map((c) => ({ criterionId: c._id, score: Math.min(10, Math.max(2, 3 + Math.floor(rand() * 8))) })).slice(0, isDraft ? 2 : criteria.length),
    }));

    const doc = { userId: req.user.id, title, category, description: '', criteria, options, isDemo: true, createdAt, updatedAt: createdAt, status: 'draft' };
    if (!isDraft) {
      const ranked = rankOptions(options, criteria);
      const followed = rand() < 0.7 || ranked.length < 2;
      const chosen = followed ? ranked[0] : ranked[1];
      const decidedAt = new Date(createdAt.getTime() + (1 + Math.floor(rand() * 3)) * DAY);
      doc.selectedOptionId = chosen.optionId;
      doc.decidedAt = decidedAt;
      doc.updatedAt = decidedAt;
      doc.status = 'decided';
      doc.reasoning = followed ? 'Went with the highest score.' : 'The numbers said one thing, my gut said another.';
      doc.assumptions = ['Things stay roughly the same for a few months'];
      const reviewOn = new Date(decidedAt.getTime() + 30 * DAY);
      doc.reviewOn = reviewOn;
      const reviewedAt = new Date(decidedAt.getTime() + (24 + Math.floor(rand() * 10)) * DAY);
      if (daysAgo >= 45 && reviewedAt.getTime() < now) {
        const rating = followed ? (rand() < 0.75 ? 5 : 4) : 2 + Math.floor(rand() * 3);
        doc.status = 'reviewed';
        doc.reviewedAt = reviewedAt;
        doc.updatedAt = reviewedAt;
        doc.outcome = { reviewDate: reviewedAt, rating, actualOutcome: rating >= 4 ? 'It worked out well.' : 'Mixed results, with a few surprises.', lessonsLearned: 'Worth writing down what I expected before I decide.' };
      }
    }
    await new Decision(doc).save({ timestamps: false });
  }
  await invalidateUser(req.user.id);
  res.status(201).json({ message: 'Sample journal loaded.' });
};

exports.clear = async (req, res) => {
  const r = await Decision.deleteMany({ userId: req.user.id, isDemo: true });
  await invalidateUser(req.user.id);
  res.json({ message: 'Sample data removed.', removed: r.deletedCount });
};
