const mongoose = require('mongoose');
if (process.env.STORAGE_MODE !== 'mongodb') {
  module.exports = require('../config/memoryStore').createMemoryModel('InterviewAnswer');
  return;
}

const interviewAnswerSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  resultId: { type: mongoose.Schema.Types.ObjectId, ref: 'Result' },
  roundType: { type: String, enum: ['technical', 'hr'], required: true },
  mode: { type: String, enum: ['complete', 'practice'], default: 'complete' },
  questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
  question: String,
  answer: { type: String, default: '', maxlength: 4000 },
  feedback: String,
  missingConcepts: [String],
  score: { type: Number, min: 0, max: 100 },
  evaluationMethod: { type: String, enum: ['rubric', 'ai'], required: true },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('InterviewAnswer', interviewAnswerSchema);
