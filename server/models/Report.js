const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  token: { type: String, required: true, unique: true },
  displayName: { type: String, required: true, maxlength: 60 },
  includeDetails: { type: Boolean, default: false },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
  signature: { type: String, required: true },
  views: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Report', reportSchema);
