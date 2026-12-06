const mongoose = require('mongoose');
if (process.env.STORAGE_MODE !== 'mongodb') {
  module.exports = require('../config/memoryStore').createMemoryModel('CodingProblem');
  return;
}

const testCaseSchema = new mongoose.Schema({
  input: { type: String, default: '' },
  expectedOutput: { type: String, required: true },
  hidden: { type: Boolean, default: false }
}, { _id: false });

const codingProblemSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  description: { type: String, required: true },
  inputDescription: { type: String, default: '' },
  outputDescription: { type: String, default: '' },
  supportedLanguages: { type: [String], default: ['java', 'javascript', 'python'] },
  sampleInput: { type: String, default: '' },
  sampleOutput: { type: String, default: '' },
  testCases: { type: [testCaseSchema], validate: v => v.length > 0 },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'easy' },
  active: { type: Boolean, default: true }
});

module.exports = mongoose.model('CodingProblem', codingProblemSchema);
