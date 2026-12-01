const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },

  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  emailVerified: { type: Boolean, default: false },
  verifyTokenHash: String,
  verifyTokenExpires: Date,
  resetTokenHash: String,
  resetTokenExpires: Date,
  passwordChangedAt: Date, // tokens issued before this are rejected

  lastActiveAt: Date,
  // { 'YYYY-MM-DD': number of actions } in the user's own timezone, used for streaks and the heatmap
  activity: { type: Map, of: Number, default: {} },
});

module.exports = mongoose.model('User', userSchema);
