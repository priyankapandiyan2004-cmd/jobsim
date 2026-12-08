const CodingProblem = require('../models/CodingProblem');
const CodingSubmission = require('../models/CodingSubmission');
const Result = require('../models/Result');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const S = require('../services/scoringService');
const exec = require('../services/codeExecutionService');
const R = require('./roundController');

const DEMO_MESSAGE = 'DEMO MODE: Judge0 is not configured, so your code was NOT executed. Only a basic static check was applied.';

async function loadProblem(progress, id) {
  if (!progress.activeQuestionIds.map(String).includes(String(id))) throw new HttpError(404, 'Problem is not part of your current attempt');
  const p = await CodingProblem.findById(id);
  if (!p) throw new HttpError(404, 'Problem not found');
  return p;
}

const publicProblem = p => ({
  id: p._id, title: p.title, difficulty: p.difficulty, description: p.description,
  inputDescription: p.inputDescription, outputDescription: p.outputDescription,
  sampleInput: p.sampleInput, sampleOutput: p.sampleOutput, supportedLanguages: p.supportedLanguages,
  visibleTests: p.testCases.filter(t => !t.hidden).length, totalTests: p.testCases.length
});

// best score per problem inside the current attempt
async function attemptScores(userId, progress) {
  const subs = await CodingSubmission.find({ userId, problemId: { $in: progress.activeQuestionIds }, createdAt: { $gte: progress.startedAt } }).select('problemId score');
  const best = {};
  subs.forEach(s => { best[String(s.problemId)] = Math.max(best[String(s.problemId)] || 0, s.score); });
  return best;
}

exports.listProblems = asyncHandler(async (req, res) => {
  const { progress } = await R.requireActiveAttempt(req.user._id, 2, req);
  const docs = await CodingProblem.find({ _id: { $in: progress.activeQuestionIds } });
  const best = await attemptScores(req.user._id, progress);
  const order = progress.activeQuestionIds.map(String);
  docs.sort((a, b) => order.indexOf(String(a._id)) - order.indexOf(String(b._id)));
  res.json({
    executionMode: exec.mode(),
    notice: exec.mode() === 'demo' ? DEMO_MESSAGE : null,
    problems: docs.map(p => ({ ...publicProblem(p), bestScore: best[String(p._id)] || 0 }))
  });
});

exports.getProblem = asyncHandler(async (req, res) => {
  const { progress } = await R.requireActiveAttempt(req.user._id, 2, req);
  const p = await loadProblem(progress, req.params.id);
  res.json({ problem: publicProblem(p), executionMode: exec.mode() });
});

function validateBody(body) {
  const { problemId, language, code } = body || {};
  if (!problemId) throw new HttpError(400, 'problemId is required');
  const err = exec.validateSource(language, code);
  if (err) throw new HttpError(400, err);
  return { problemId, language, code };
}

// Run against the sample (non-hidden) test cases only; nothing is saved
exports.run = asyncHandler(async (req, res) => {
  const { problemId, language, code } = validateBody(req.body);
  const { progress } = await R.requireActiveAttempt(req.user._id, 2, req);
  const p = await loadProblem(progress, problemId);
  if (!p.supportedLanguages.includes(language)) throw new HttpError(400, 'Language not supported for this problem');
  if (exec.mode() === 'demo') {
    return res.json({ mode: 'demo', executed: false, message: DEMO_MESSAGE, results: [] });
  }
  const tests = p.testCases.filter(t => !t.hidden);
  try {
    const results = await exec.runTests(language, code, tests);
    res.json({ mode: 'judge0', executed: true, results, passed: results.filter(r => r.passed).length, total: results.length });
  } catch (e) {
    console.error('Judge0 error:', e.message);
    throw new HttpError(502, 'The code execution service is unavailable right now. Try again shortly.');
  }
});

exports.submit = asyncHandler(async (req, res) => {
  const { problemId, language, code } = validateBody(req.body);
  const { progress, mode: interviewMode } = await R.requireActiveAttempt(req.user._id, 2, req);
  const p = await loadProblem(progress, problemId);
  if (!p.supportedLanguages.includes(language)) throw new HttpError(400, 'Language not supported for this problem');

  const executionMode = exec.mode();
  let results, score, status;
  if (executionMode === 'judge0') {
    try {
      results = await exec.runTests(language, code, p.testCases);
    } catch (e) {
      console.error('Judge0 error:', e.message);
      throw new HttpError(502, 'The code execution service is unavailable right now. Your submission was not recorded; try again.');
    }
    const passed = results.filter(r => r.passed).length;
    score = S.round2((passed / results.length) * 100);
    status = passed === results.length ? 'Accepted' : passed === 0 ? 'Failed all test cases' : 'Partially correct';
  } else {
    const ok = exec.demoCheck(language, code);
    results = p.testCases.map((t, i) => ({ index: i + 1, passed: false, status: 'Not executed (demo mode)', hidden: Boolean(t.hidden), input: t.hidden ? '(hidden)' : t.input, expected: t.hidden ? '(hidden)' : t.expectedOutput, actual: '' }));
    score = ok ? 100 : 0;
    status = ok ? 'Demo: static check passed (code NOT executed)' : 'Demo: static check failed (code NOT executed)';
  }
  const sub = await CodingSubmission.create({
    userId: req.user._id, mode: interviewMode, problemId: p._id, language, sourceCode: code, executionMode,
    executionStatus: status, testCaseResults: results, score
  });
  const best = await attemptScores(req.user._id, progress);
  res.status(201).json({ submissionId: sub._id, mode: executionMode, executed: executionMode === 'judge0', message: executionMode === 'demo' ? DEMO_MESSAGE : null, status, score, results, bestScore: best[String(p._id)] || 0 });
});

exports.submissions = asyncHandler(async (req, res) => {
  const filter = { userId: req.user._id };
  if (req.query.problemId) filter.problemId = req.query.problemId;
  const subs = await CodingSubmission.find(filter).sort({ createdAt: -1 }).limit(30).populate('problemId', 'title').select('problemId language executionStatus executionMode score createdAt');
  res.json({ submissions: subs.map(s => ({ id: s._id, problem: s.problemId ? s.problemId.title : 'Removed problem', language: s.language, status: s.executionStatus, mode: s.executionMode, score: s.score, createdAt: s.createdAt })) });
});

// Student ends the coding round: score = average of the best score for each problem in this attempt
exports.finish = asyncHandler(async (req, res) => {
  const { progress, mode } = await R.requireActiveAttempt(req.user._id, 2, req);
  const best = await attemptScores(req.user._id, progress);
  const probs = await CodingProblem.find({ _id: { $in: progress.activeQuestionIds } }).select('title');
  const ids = progress.activeQuestionIds.map(String);
  const perProblem = ids.map(id => ({ problemId: id, title: (probs.find(p => String(p._id) === id) || {}).title || 'Problem', bestScore: best[id] || 0 }));
  const percentage = S.round2(perProblem.reduce((s, p) => s + p.bestScore, 0) / perProblem.length);
  const usedDemo = await CodingSubmission.exists({ userId: req.user._id, problemId: { $in: ids }, createdAt: { $gte: progress.startedAt }, executionMode: 'demo' });

  const outcome = await R.recordRoundResult(req.user._id, 2, percentage, req);
  const resultDoc = await Result.create({
    userId: req.user._id, kind: 'round', mode, roundNumber: 2, roundName: S.ROUNDS[2].title,
    percentage: outcome.percentage, passed: outcome.passed, passMark: outcome.passMark,
    details: {
      performance: S.performanceLabel(percentage), executionMode: usedDemo ? 'demo' : 'judge0', perProblem,
      solved: perProblem.filter(p => p.bestScore === 100).length, total: perProblem.length,
      note: usedDemo ? 'Some submissions were checked in DEMO mode (code was not executed).' : ''
    }
  });
  await R.completePracticeAttempt(req, progress, resultDoc._id, outcome);
  res.status(201).json({ resultId: resultDoc._id, percentage: outcome.percentage, passed: outcome.passed, passMark: outcome.passMark });
});
