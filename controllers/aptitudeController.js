const mongoose = require('mongoose');
const Question = require('../models/Question');
const Result = require('../models/Result');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const S = require('../services/scoringService');
const R = require('./roundController');

// Keep the order chosen at start; never send correct answers or explanations
function inOrder(ids, docs) {
  const map = new Map(docs.map(d => [String(d._id), d]));
  return ids.map(id => map.get(String(id))).filter(Boolean);
}

exports.getQuestions = asyncHandler(async (req, res) => {
  const { progress, settings } = await R.requireActiveAttempt(req.user._id, 1, req);
  const docs = await Question.find({ _id: { $in: progress.activeQuestionIds } }).select('category question options');
  res.json({
    durationSeconds: settings.assessmentSettings.aptitudeMinutes * 60,
    remainingSeconds: R.remainingSeconds(progress, 1, settings),
    savedAnswers: progress.savedAnswers || {},
    questions: inOrder(progress.activeQuestionIds, docs).map(q => ({ id: q._id, category: q.category, question: q.question, options: q.options }))
  });
});

exports.submit = asyncHandler(async (req, res) => {
  const { progress, settings, mode } = await R.requireActiveAttempt(req.user._id, 1, req);
  const answers = req.body && req.body.answers;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new HttpError(400, 'answers must be an object of questionId -> option index');

  const allowed = new Set(progress.activeQuestionIds.map(String));
  for (const [qid, val] of Object.entries(answers)) {
    if (!allowed.has(qid)) throw new HttpError(400, 'Answer supplied for a question that is not part of this attempt');
    if (val !== null && !(Number.isInteger(val) && val >= 0 && val <= 3)) throw new HttpError(400, 'Each answer must be an option index from 0 to 3');
  }

  const docs = inOrder(progress.activeQuestionIds, await Question.find({ _id: { $in: progress.activeQuestionIds } }));
  let correct = 0, unanswered = 0;
  const byCategory = {};
  const review = docs.map(q => {
    const sel = answers[String(q._id)];
    const answered = Number.isInteger(sel);
    const isCorrect = answered && sel === q.correctAnswer;
    if (!answered) unanswered++;
    if (isCorrect) correct++;
    const c = (byCategory[q.category] = byCategory[q.category] || { total: 0, correct: 0 });
    c.total++; if (isCorrect) c.correct++;
    return { questionId: q._id, category: q.category, question: q.question, options: q.options, selected: answered ? sel : null, correctAnswer: q.correctAnswer, isCorrect, explanation: q.explanation };
  });
  const total = docs.length;
  const percentage = S.round2((correct / total) * 100);
  const timeTaken = Math.round((Date.now() - progress.startedAt.getTime()) / 1000);

  const outcome = await R.recordRoundResult(req.user._id, 1, percentage, req);
  const resultDoc = await Result.create({
    userId: req.user._id, kind: 'round', mode, roundNumber: 1, roundName: S.ROUNDS[1].title,
    percentage: outcome.percentage, passed: outcome.passed, passMark: outcome.passMark,
    details: {
      total, correct, incorrect: total - correct - unanswered, unanswered, timeTakenSeconds: timeTaken,
      performance: S.performanceLabel(percentage), byCategory, review
    }
  });
  await R.completePracticeAttempt(req, progress, resultDoc._id, outcome);
  res.status(201).json({ resultId: resultDoc._id, percentage: outcome.percentage, passed: outcome.passed, passMark: outcome.passMark });
});
