const Decision = require('../models/Decision');
const User = require('../models/User');
const cache = require('../utils/cache');
const { computeAnalytics } = require('../utils/analytics');
const { tzOffset } = require('../utils/time');

// Analytics scans every decision a user has and the ticker asks for it on each page change, so it is cached.
// The key includes the timezone offset because "today" differs per timezone. Writes clear it (see utils/cache.js).
exports.get = async (req, res) => {
  const tz = tzOffset(req);
  const { value, hit } = await cache.wrap(`analytics:${req.user.id}:${tz}`, 300, async () => {
    const [decisions, user] = await Promise.all([
      Decision.find({ userId: req.user.id }).lean(),
      User.findById(req.user.id).lean(),
    ]);
    return computeAnalytics({ decisions, user, tzOffset: tz });
  });
  res.set('X-Cache', hit ? 'HIT' : 'MISS');
  res.json({ analytics: value });
};
