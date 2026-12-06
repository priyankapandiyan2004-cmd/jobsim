// Shared logic for Round 3 (technical interview) and Round 4 (HR interview)
const Question = require('../models/Question');
const InterviewAnswer = require('../models/InterviewAnswer');
const Result = require('../models/Result');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const S = require('./scoringService');
const { evaluateAnswers } = require('./evaluationService');
const R = require('../controllers/roundController');

module.exports = function interviewController(roundType, roundNumber) {
  const getQuestions = asyncHandler(async (req, res) => {
    const { progress } = await R.requireActiveAttempt(req.user._id, roundNumber);
    const docs = await Question.find({ _id: { $in: progress.activeQuestionIds } }).sort({ _id: 1 }).select('category question');
    res.json({
      evaluationMethod: process.env.AI_API_KEY ? 'ai (falls back to rubric if the AI service fails)' : 'rubric',
      questions: docs.map(q => ({ id: q._id, category: q.category, question: q.question }))
    });
  });

  const submit = asyncHandler(async (req, res) => {
    const { progress } = await R.requireActiveAttempt(req.user._id, roundNumber);
    const answers = req.body && req.body.answers;
    if (!Array.isArray(answers)) throw new HttpError(400, 'answers must be an array of { questionId, answer }');
    const allowed = new Set(progress.activeQuestionIds.map(String));
    const map = {};
    for (const a of answers) {
      if (!a || !allowed.has(String(a.questionId))) throw new HttpError(400, 'Answer supplied for a question that is not part of this attempt');
      if (typeof a.answer !== 'string') throw new HttpError(400, 'Each answer must be text');
      if (a.answer.length > 4000) throw new HttpError(400, 'An answer is too long (max 4000 characters)');
      map[String(a.questionId)] = a.answer;
    }
    if (!Object.values(map).some(v => v.trim())) throw new HttpError(400, 'Write at least one answer before submitting');

    const questions = await Question.find({ _id: { $in: progress.activeQuestionIds } }).sort({ _id: 1 });
    const { method, aiNote, evals } = await evaluateAnswers(roundType, questions, map);
    const percentage = S.round2(evals.reduce((s, e) => s + e.score, 0) / evals.length);

    // category summary -> strengths / improvements
    const cat = {};
    evals.forEach(e => { (cat[e.category] = cat[e.category] || []).push(e.score); });
    const catAvg = Object.entries(cat).map(([name, arr]) => ({ name, avg: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) }));
    const strengths = catAvg.filter(c => c.avg >= 70).map(c => `${c.name} (${c.avg}%)`);
    const improvements = catAvg.filter(c => c.avg < 60).map(c => `${c.name} (${c.avg}%)`);
    const missing = [...new Set(evals.flatMap(e => e.missingConcepts || []))].slice(0, 8);

    const outcome = await S.recordAttempt(req.user._id, roundNumber, percentage);
    const resultDoc = await Result.create({
      userId: req.user._id, kind: 'round', roundNumber, roundName: S.ROUNDS[roundNumber].title,
      percentage: outcome.percentage, passed: outcome.passed, passMark: outcome.passMark,
      details: {
        evaluationMethod: method, evaluationNote: aiNote,
        performance: S.performanceLabel(percentage), strengths, improvements, missingConcepts: missing,
        answeredCount: evals.filter(e => e.answer).length, total: evals.length,
        items: evals.map(e => ({ questionId: e.questionId, category: e.category, question: e.question, answer: e.answer, score: e.score, feedback: e.feedback, missingConcepts: e.missingConcepts, breakdown: e.breakdown }))
      }
    });
    await InterviewAnswer.insertMany(evals.map(e => ({
      userId: req.user._id, resultId: resultDoc._id, roundType, questionId: e.questionId, question: e.question,
      answer: e.answer, feedback: e.feedback, missingConcepts: e.missingConcepts, score: e.score, evaluationMethod: method
    })));
    res.status(201).json({ resultId: resultDoc._id, percentage: outcome.percentage, passed: outcome.passed, passMark: outcome.passMark, evaluationMethod: method });
  });

  return { getQuestions, submit };
};
