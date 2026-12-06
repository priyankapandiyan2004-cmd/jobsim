const mongoose = require('mongoose');
const User = require('../models/User');
const Question = require('../models/Question');
const CodingProblem = require('../models/CodingProblem');
const RoundProgress = require('../models/RoundProgress');
const Result = require('../models/Result');
const PlatformSettings = require('../models/PlatformSettings');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const S = require('../services/scoringService');

exports.students = asyncHandler(async (req, res) => {
  const users = await User.find({ role: 'student' }).sort({ createdAt: -1 }).limit(500);
  const prog = await RoundProgress.find({ userId: { $in: users.map(u => u._id) } });
  const finals = await Result.find({ kind: 'final' }).select('userId overallPercentage');
  res.json({
    students: users.map(u => {
      const mine = prog.filter(p => String(p.userId) === String(u._id)).sort((a, b) => a.roundNumber - b.roundNumber);
      const f = finals.find(x => String(x.userId) === String(u._id));
      return {
        id: u._id, fullName: u.fullName, email: u.email, college: u.profile.college, createdAt: u.createdAt,
        rounds: [1, 2, 3, 4].map(n => { const p = mine.find(x => x.roundNumber === n); return p ? { status: p.status, best: p.bestScore, attempts: p.attempts, qualified: p.isQualified } : { status: 'locked', best: 0, attempts: 0, qualified: false }; }),
        completed: mine.filter(p => p.isQualified).length,
        overall: f ? f.overallPercentage : null
      };
    })
  });
});

exports.studentDetail = asyncHandler(async (req, res) => {
  const u = await User.findOne({ _id: req.params.id, role: 'student' });
  if (!u) throw new HttpError(404, 'Student not found');
  const results = await Result.find({ userId: u._id, kind: 'round' }).sort({ completedAt: -1 }).select('roundNumber roundName percentage passed completedAt');
  res.json({ student: { id: u._id, fullName: u.fullName, email: u.email, profile: u.profile }, results });
});

exports.results = asyncHandler(async (req, res) => {
  const items = await Result.find({ kind: 'round' }).sort({ completedAt: -1 }).limit(200).populate('userId', 'fullName email').select('userId roundNumber roundName percentage passed completedAt');
  const completed = await Result.countDocuments({ kind: 'final' });
  res.json({
    finalReportsGenerated: completed,
    results: items.map(r => ({ id: r._id, student: r.userId ? r.userId.fullName : 'Deleted user', email: r.userId ? r.userId.email : '', roundNumber: r.roundNumber, roundName: r.roundName, percentage: r.percentage, passed: r.passed, completedAt: r.completedAt }))
  });
});

// ---------- Questions (aptitude / technical / hr) ----------
function cleanQuestion(b) {
  const roundType = b.roundType;
  if (!['aptitude', 'technical', 'hr'].includes(roundType)) throw new HttpError(400, 'roundType must be aptitude, technical or hr');
  const q = { roundType, category: String(b.category || '').trim(), question: String(b.question || '').trim(), explanation: String(b.explanation || '').trim(), difficulty: ['easy', 'medium', 'hard'].includes(b.difficulty) ? b.difficulty : 'easy' };
  if (!q.category || q.question.length < 5) throw new HttpError(400, 'Category and a question of at least 5 characters are required');
  if (roundType === 'aptitude') {
    if (!Array.isArray(b.options) || b.options.length !== 4 || b.options.some(o => !String(o).trim())) throw new HttpError(400, 'Aptitude questions need exactly 4 non-empty options');
    q.options = b.options.map(o => String(o).trim());
    const c = Number(b.correctAnswer);
    if (!Number.isInteger(c) || c < 0 || c > 3) throw new HttpError(400, 'correctAnswer must be an option index 0-3');
    q.correctAnswer = c;
  } else {
    q.options = [];
    q.keywords = (Array.isArray(b.keywords) ? b.keywords : String(b.keywords || '').split(',')).map(k => String(k).trim()).filter(Boolean).slice(0, 15);
    if (q.keywords.length < 2) throw new HttpError(400, 'Provide at least 2 rubric keywords (comma separated)');
  }
  return q;
}

exports.listQuestions = asyncHandler(async (req, res) => {
  const filter = req.query.roundType ? { roundType: req.query.roundType } : {};
  res.json({ questions: await Question.find(filter).sort({ roundType: 1, _id: 1 }) });
});
exports.createQuestion = asyncHandler(async (req, res) => {
  res.status(201).json({ question: await Question.create(cleanQuestion(req.body || {})) });
});
exports.updateQuestion = asyncHandler(async (req, res) => {
  const q = await Question.findByIdAndUpdate(req.params.id, cleanQuestion(req.body || {}), { new: true, runValidators: true });
  if (!q) throw new HttpError(404, 'Question not found');
  res.json({ question: q });
});
exports.deleteQuestion = asyncHandler(async (req, res) => {
  const q = await Question.findByIdAndDelete(req.params.id);
  if (!q) throw new HttpError(404, 'Question not found');
  res.json({ message: 'Question deleted' });
});

// ---------- Coding problems ----------
function cleanProblem(b) {
  const title = String(b.title || '').trim();
  const description = String(b.description || '').trim();
  if (title.length < 3 || description.length < 10) throw new HttpError(400, 'Title and a description of at least 10 characters are required');
  const tcs = Array.isArray(b.testCases) ? b.testCases : [];
  if (!tcs.length || tcs.some(t => typeof t.expectedOutput !== 'string' || !t.expectedOutput.trim())) throw new HttpError(400, 'Add at least one test case with an expected output');
  return {
    slug: String(b.slug || title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    title, description,
    inputDescription: String(b.inputDescription || ''), outputDescription: String(b.outputDescription || ''),
    sampleInput: String(b.sampleInput || ''), sampleOutput: String(b.sampleOutput || ''),
    difficulty: ['easy', 'medium', 'hard'].includes(b.difficulty) ? b.difficulty : 'easy',
    supportedLanguages: ['java', 'javascript', 'python'],
    testCases: tcs.map(t => ({ input: String(t.input || ''), expectedOutput: String(t.expectedOutput), hidden: Boolean(t.hidden) }))
  };
}
exports.listProblems = asyncHandler(async (req, res) => res.json({ problems: await CodingProblem.find().sort({ _id: 1 }) }));
exports.createProblem = asyncHandler(async (req, res) => res.status(201).json({ problem: await CodingProblem.create(cleanProblem(req.body || {})) }));
exports.updateProblem = asyncHandler(async (req, res) => {
  const p = await CodingProblem.findByIdAndUpdate(req.params.id, cleanProblem(req.body || {}), { new: true, runValidators: true });
  if (!p) throw new HttpError(404, 'Problem not found');
  res.json({ problem: p });
});
exports.deleteProblem = asyncHandler(async (req, res) => {
  const p = await CodingProblem.findByIdAndDelete(req.params.id);
  if (!p) throw new HttpError(404, 'Problem not found');
  res.json({ message: 'Problem deleted' });
});

// ---------- Settings ----------
exports.getSettings = asyncHandler(async (req, res) => res.json({ settings: await PlatformSettings.get() }));
exports.updateSettings = asyncHandler(async (req, res) => {
  const s = await PlatformSettings.get();
  const b = req.body || {};
  const num = (v, lo, hi, name) => { const n = Number(v); if (!Number.isFinite(n) || n < lo || n > hi) throw new HttpError(400, `${name} must be between ${lo} and ${hi}`); return n; };
  if (b.passingPercentage !== undefined) s.passingPercentage = num(b.passingPercentage, 1, 100, 'Passing percentage');
  const a = b.assessmentSettings || {};
  if (a.aptitudeMinutes !== undefined) s.assessmentSettings.aptitudeMinutes = num(a.aptitudeMinutes, 1, 180, 'Aptitude minutes');
  if (a.aptitudeQuestionCount !== undefined) s.assessmentSettings.aptitudeQuestionCount = num(a.aptitudeQuestionCount, 5, 100, 'Aptitude question count');
  if (a.codingProblemCount !== undefined) s.assessmentSettings.codingProblemCount = num(a.codingProblemCount, 1, 10, 'Coding problem count');
  await s.save();
  res.json({ settings: s });
});
