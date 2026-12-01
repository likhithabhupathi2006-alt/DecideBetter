const mongoose = require('mongoose');

const ratingSchema = new mongoose.Schema(
  {
    criterionId: { type: mongoose.Schema.Types.ObjectId, required: true },
    score: { type: Number, required: true, min: 1, max: 10 },
  },
  { _id: false }
);

const optionSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  pros: [{ type: String, trim: true, maxlength: 300 }],
  cons: [{ type: String, trim: true, maxlength: 300 }],
  ratings: [ratingSchema],
});

const criterionSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  weight: { type: Number, required: true, min: 0, max: 100 },
});

const decisionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '', trim: true, maxlength: 2000 },
    category: {
      type: String,
      enum: ['career', 'education', 'personal', 'purchase', 'other'],
      default: 'other',
    },
    status: { type: String, enum: ['draft', 'decided', 'reviewed'], default: 'draft' },
    options: [optionSchema],
    criteria: [criterionSchema],
    selectedOptionId: { type: mongoose.Schema.Types.ObjectId, default: null },
    decidedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
    lastReminderAt: { type: Date, default: null }, // set by the reminder cron job
    reviewOn: { type: Date, default: null }, // reminder: when to look back on this decision
    reasoning: { type: String, default: '', maxlength: 3000 },
    assumptions: [{ type: String, trim: true, maxlength: 300 }],
    outcome: {
      reviewDate: { type: Date, default: null },
      actualOutcome: { type: String, default: '', maxlength: 3000 },
      lessonsLearned: { type: String, default: '', maxlength: 3000 },
      rating: { type: Number, min: 1, max: 5, default: null }, // how did it turn out? 1 to 5
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Decision', decisionSchema);
