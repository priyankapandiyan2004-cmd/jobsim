const mongoose = require('mongoose');
if (process.env.STORAGE_MODE !== 'mongodb') {
  module.exports = require('../config/memoryStore').createMemoryModel('PracticeAttempt');
  return;
}

const practiceAttemptSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  roundNumber: { type: Number, min: 1, max: 4, required: true, index: true },
  mode: { type: String, enum: ['practice'], default: 'practice' },
  role: { type: String, trim: true, maxlength: 80 },
  startedAt: { type: Date, default: Date.now },
  activeQuestionIds: [{ type: mongoose.Schema.Types.ObjectId }],
  savedAnswers: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
  score: { type: Number, min: 0, max: 100 },
  passed: Boolean,
  resultId: { type: mongoose.Schema.Types.ObjectId, ref: 'Result' },
  completedAt: Date
});

practiceAttemptSchema.index({ userId: 1, roundNumber: 1, startedAt: -1 });
module.exports = mongoose.model('PracticeAttempt', practiceAttemptSchema);
