const mongoose = require('mongoose');
if (process.env.STORAGE_MODE !== 'mongodb') {
  module.exports = require('../config/memoryStore').createMemoryModel('RoundProgress');
  return;
}

const attemptSchema = new mongoose.Schema({
  score: Number,
  passed: Boolean,
  at: { type: Date, default: Date.now }
}, { _id: false });

const roundProgressSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  roundNumber: { type: Number, min: 1, max: 4, required: true },
  status: { type: String, enum: ['locked', 'unlocked', 'in_progress', 'passed', 'failed'], default: 'unlocked' },
  attempts: { type: Number, default: 0 },
  bestScore: { type: Number, default: 0 },
  latestScore: { type: Number, default: 0 },
  isQualified: { type: Boolean, default: false },
  history: [attemptSchema],
  // Active attempt (set by POST /api/rounds/:id/start, cleared on submit)
  startedAt: Date,
  activeQuestionIds: [{ type: mongoose.Schema.Types.ObjectId }],
  activeRole: { type: String, trim: true, maxlength: 80 },
  savedAnswers: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
  updatedAt: { type: Date, default: Date.now }
});
roundProgressSchema.index({ userId: 1, roundNumber: 1 }, { unique: true });

module.exports = mongoose.model('RoundProgress', roundProgressSchema);
