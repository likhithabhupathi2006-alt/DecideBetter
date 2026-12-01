const User = require('../models/User');
const { localDay, tzOffset } = require('./time');
const { invalidateUser } = require('./cache');

// Count one action for today (in the user's timezone). Feeds streaks and the heatmap.
exports.logActivity = (req) =>
  User.updateOne({ _id: req.user.id }, { $inc: { [`activity.${localDay(new Date(), tzOffset(req))}`]: 1 } });

// Call after any write to a user's decisions: logs the day for streaks and clears their cached analytics.
exports.afterWrite = async (req) => { await exports.logActivity(req); await invalidateUser(req.user.id); };
