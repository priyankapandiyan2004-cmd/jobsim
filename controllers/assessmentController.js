const mongoose = require('mongoose');
const Question = require('../models/Question');
const Result = require('../models/Result');
const { ROLES, bySlug } = require('../config/roles');

const performanceFor = (pct) => (pct >= 80 ? 'Excellent' : pct >= 60 ? 'Good' : pct >= 40 ? 'Average' : 'Needs Improvement');

const slugOf = (title) => (ROLES.find((r) => r.title === title) || {}).slug || null;

const summary = (r) => ({
  id: r._id,
  role: r.role,
  roleSlug: slugOf(r.role),
  totalQuestions: r.totalQuestions,
  correctAnswers: r.correctAnswers,
  incorrectAnswers: r.incorrectAnswers,
  score: r.score,
  percentage: r.percentage,
  performance: r.performance,
  createdAt: r.createdAt
});

// GET /api/roles
exports.getRoles = async (req, res, next) => {
  try {
    const roles = await Promise.all(
      ROLES.map(async (r) => ({ ...r, questionCount: await Question.countDocuments({ role: r.title }) }))
    );
    res.json({ roles });
  } catch (err) {
    next(err);
  }
};

// GET /api/questions/:role  (correct answers and explanations are NOT sent)
exports.getQuestions = async (req, res, next) => {
  try {
    const role = bySlug(req.params.role);
    if (!role) return res.status(404).json({ message: 'Unknown job role.' });

    const questions = await Question.find({ role: role.title }).select('-correctAnswer -explanation -__v').sort({ _id: 1 }).lean();
    if (!questions.length) return res.status(404).json({ message: 'No questions found. Run "npm run seed" first.' });

    res.json({ role: { slug: role.slug, title: role.title }, questions });
  } catch (err) {
    next(err);
  }
};

// POST /api/assessments/submit   body: { role: slug, answers: [{ questionId, selected }] }
exports.submit = async (req, res, next) => {
  try {
    const { role: roleSlug, answers } = req.body || {};
    const role = bySlug(roleSlug);
    if (!role) return res.status(400).json({ message: 'A valid job role is required.' });
    if (!Array.isArray(answers) || answers.length > 100) return res.status(400).json({ message: 'Answers must be an array.' });

    const chosen = new Map();
    for (const a of answers) {
      if (!a || !mongoose.isValidObjectId(a.questionId) || !Number.isInteger(a.selected) || a.selected < 0 || a.selected > 3)
        return res.status(400).json({ message: 'Each answer needs a valid questionId and a selected option (0-3).' });
      chosen.set(String(a.questionId), a.selected);
    }

    // Answer key is read from the database - the client never supplies scores.
    const questions = await Question.find({ role: role.title }).sort({ _id: 1 }).lean();
    if (!questions.length) return res.status(404).json({ message: 'No questions found for this role.' });

    const validIds = new Set(questions.map((q) => String(q._id)));
    for (const id of chosen.keys())
      if (!validIds.has(id)) return res.status(400).json({ message: 'Submission contains a question from a different role.' });

    const snapshot = questions.map((q) => {
      const selected = chosen.has(String(q._id)) ? chosen.get(String(q._id)) : -1;
      return {
        questionId: q._id,
        question: q.question,
        options: q.options,
        selected,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        isCorrect: selected === q.correctAnswer
      };
    });

    const total = snapshot.length;
    const correct = snapshot.filter((a) => a.isCorrect).length;
    const percentage = Math.round((correct / total) * 100);

    const result = await Result.create({
      userId: req.user._id,
      role: role.title,
      totalQuestions: total,
      correctAnswers: correct,
      incorrectAnswers: total - correct, // unanswered questions count as incorrect
      score: correct,
      percentage,
      performance: performanceFor(percentage),
      answers: snapshot
    });

    res.status(201).json({ result: summary(result) });
  } catch (err) {
    next(err);
  }
};

// GET /api/assessments/history
exports.history = async (req, res, next) => {
  try {
    const results = await Result.find({ userId: req.user._id }).select('-answers').sort({ createdAt: -1 }).lean();
    res.json({ results: results.map(summary) });
  } catch (err) {
    next(err);
  }
};

// GET /api/assessments/:id  (owner only)
exports.getById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid result id.' });

    // Filtering by userId means another user's result looks exactly like a missing one (404).
    const result = await Result.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!result) return res.status(404).json({ message: 'Result not found.' });

    res.json({ result: { ...summary(result), review: result.answers } });
  } catch (err) {
    next(err);
  }
};
