const mongoose = require('mongoose');
if (process.env.STORAGE_MODE !== 'mongodb') {
  module.exports = require('../config/memoryStore').createMemoryModel('Question');
  return;
}

// Used for all question-based rounds: aptitude, technical, hr
const questionSchema = new mongoose.Schema({
  roundType: { type: String, enum: ['aptitude', 'technical', 'hr'], required: true, index: true },
  category: { type: String, required: true, trim: true },
  question: { type: String, required: true, trim: true },
  options: { type: [String], default: [] },          // aptitude only (4 options)
  correctAnswer: { type: Number, min: 0, max: 3 },   // aptitude only: index of correct option
  explanation: { type: String, default: '' },
  // Interview rubric (technical + hr): keywords a good answer mentions
  keywords: { type: [String], default: [] },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'easy' },
  active: { type: Boolean, default: true }
});

questionSchema.pre('validate', function (next) {
  if (this.roundType === 'aptitude') {
    if (!this.options || this.options.length !== 4) return next(new Error('Aptitude questions need exactly 4 options'));
    if (this.correctAnswer === undefined || this.correctAnswer === null) return next(new Error('Aptitude questions need a correctAnswer index'));
  }
  next();
});

module.exports = mongoose.model('Question', questionSchema);
