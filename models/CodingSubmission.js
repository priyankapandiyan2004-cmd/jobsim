const mongoose = require('mongoose');
if (process.env.STORAGE_MODE !== 'mongodb') {
  module.exports = require('../config/memoryStore').createMemoryModel('CodingSubmission');
  return;
}

const codingSubmissionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  mode: { type: String, enum: ['complete', 'practice'], default: 'complete' },
  problemId: { type: mongoose.Schema.Types.ObjectId, ref: 'CodingProblem', required: true },
  language: { type: String, enum: ['java', 'javascript', 'python'], required: true },
  sourceCode: { type: String, required: true, maxlength: 20000 },
  executionMode: { type: String, enum: ['judge0', 'demo'], required: true },
  executionStatus: { type: String, required: true },
  testCaseResults: [{
    index: Number, passed: Boolean, status: String, hidden: Boolean,
    input: String, expected: String, actual: String
  }],
  score: { type: Number, default: 0 }, // percentage of test cases passed
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('CodingSubmission', codingSubmissionSchema);
