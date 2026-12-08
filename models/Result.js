const mongoose = require('mongoose');
if (process.env.STORAGE_MODE !== 'mongodb') {
  module.exports = require('../config/memoryStore').createMemoryModel('Result');
  return;
}

// One document per submitted attempt of a round (aptitude / coding / technical / hr).
// The final report is stored as a document with kind = 'final'.
const resultSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  kind: { type: String, enum: ['round', 'final'], default: 'round' },
  mode: { type: String, enum: ['complete', 'practice'], default: 'complete', index: true },
  roundNumber: { type: Number, min: 1, max: 4 },
  roundName: String,
  percentage: { type: Number, min: 0, max: 100 },
  passed: Boolean,
  passMark: Number,
  details: { type: mongoose.Schema.Types.Mixed }, // totals, per-question review, feedback
  // Final report fields
  roundScores: {
    aptitude: Number, coding: Number, technical: Number, hr: Number
  },
  overallPercentage: Number,
  qualificationStatus: String,
  strengths: [String],
  improvements: [String],
  finalFeedback: String,
  completedAt: { type: Date, default: Date.now }
});
resultSchema.index({ userId: 1, kind: 1, completedAt: -1 });

module.exports = mongoose.model('Result', resultSchema);
