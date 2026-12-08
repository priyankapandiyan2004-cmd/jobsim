const Question = require('../models/Question');
const CodingProblem = require('../models/CodingProblem');
const PlatformSettings = require('../models/PlatformSettings');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const S = require('../services/scoringService');
const code = require('../services/codeExecutionService');
const { ROLE_NAMES } = require('../config/interviewRoles');
const PracticeAttempt = require('../models/PracticeAttempt');

const GRACE_SECONDS = 30;
const OTHER_ROUNDS_MAX_MINUTES = 180;

function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

async function questionIdsForRound(roundNumber) {
  if (roundNumber === 3) {
    const technical = await Question.find({ roundType: 'technical', active: true }).sort({ _id: 1 }).select('_id');
    return technical.map(question => question._id);
  }
  if (roundNumber === 4) {
    const qs = await Question.find({ roundType: 'hr', active: true }).sort({ _id: 1 }).select('_id');
    return qs.map(question => question._id);
  }
  return [];
}

const limitSeconds = (n, settings) => (n === 1 ? settings.assessmentSettings.aptitudeMinutes * 60 : OTHER_ROUNDS_MAX_MINUTES * 60);

function remainingSeconds(progress, n, settings) {
  if (!progress.startedAt) return 0;
  const elapsed = (Date.now() - progress.startedAt.getTime()) / 1000;
  return Math.max(0, Math.floor(limitSeconds(n, settings) - elapsed));
}

// An attempt is "active" if it was started, has questions and hasn't run past its time limit (+ grace)
function attemptIsActive(progress, n, settings) {
  if (!progress.startedAt || !progress.activeQuestionIds.length) return false;
  const elapsed = (Date.now() - progress.startedAt.getTime()) / 1000;
  return elapsed <= limitSeconds(n, settings) + GRACE_SECONDS;
}

function derivedStatus(p) {
  if (p.isQualified) return 'passed';
  if (p.startedAt && p.activeQuestionIds.length) return 'in_progress';
  return p.status === 'in_progress' ? 'unlocked' : p.status;
}

exports.derivedStatus = derivedStatus;
exports.attemptIsActive = attemptIsActive;
exports.remainingSeconds = remainingSeconds;

// Used by question/problem endpoints: returns progress + settings, or throws if no active attempt exists.
exports.requireActiveAttempt = async function (userId, n, req) {
  if (req && req.get('x-interview-mode') === 'practice') {
    const attemptId = req.get('x-practice-attempt');
    if (!attemptId) throw new HttpError(409, 'Start a practice attempt before opening this round.');
    const progress = await PracticeAttempt.findById(attemptId);
    if (!progress || String(progress.userId) !== String(userId) || progress.roundNumber !== n) {
      throw new HttpError(404, 'Practice attempt not found.');
    }
    if (progress.completedAt) throw new HttpError(409, 'This practice attempt has ended. Start a new practice attempt.');
    const settings = await PlatformSettings.get();
    if (!attemptIsActive(progress, n, settings)) throw new HttpError(409, 'This practice attempt expired. Start a new practice attempt.');
    return { progress, settings, mode: 'practice' };
  }
  const progress = await S.assertAccess(userId, n);
  const settings = await PlatformSettings.get();
  if (!attemptIsActive(progress, n, settings)) {
    throw new HttpError(409, 'No active attempt (it may have expired). Start the round again.');
  }
  return { progress, settings, mode: 'complete' };
};

exports.recordRoundResult = async function (userId, n, percentage, req) {
  if (!req || req.get('x-interview-mode') !== 'practice') return S.recordAttempt(userId, n, percentage);
  const passMark = await S.getPassMark();
  const pct = S.round2(percentage);
  return { passed: pct >= passMark, passMark, percentage: pct };
};

exports.completePracticeAttempt = async function (req, progress, resultId, outcome) {
  if (!req || req.get('x-interview-mode') !== 'practice') return;
  progress.score = outcome.percentage;
  progress.passed = outcome.passed;
  progress.resultId = resultId;
  progress.completedAt = new Date();
  await progress.save();
};

exports.saveAnswers = asyncHandler(async (req, res) => {
  const n = S.validRound(req.params.roundId);
  const { progress } = await exports.requireActiveAttempt(req.user._id, n, req);
  const submitted = req.body && req.body.answers;
  if (!submitted || typeof submitted !== 'object' || Array.isArray(submitted)) {
    throw new HttpError(400, 'answers must be an object keyed by question id.');
  }
  const allowed = new Set(progress.activeQuestionIds.map(String));
  const savedAnswers = {};
  Object.entries(submitted).forEach(([questionId, answer]) => {
    if (!allowed.has(questionId)) throw new HttpError(400, 'Answer supplied for a question that is not part of this attempt.');
    if (n === 1) {
      if (answer !== null && (!Number.isInteger(answer) || answer < 0 || answer > 3)) {
        throw new HttpError(400, 'Aptitude answers must be option indexes from 0 to 3.');
      }
    } else if (typeof answer !== 'string' || answer.length > 4000) {
      throw new HttpError(400, 'Interview answers must be text no longer than 4000 characters.');
    }
    savedAnswers[questionId] = answer;
  });
  progress.savedAnswers = savedAnswers;
  await progress.save();
  res.json({ saved: true });
});

exports.listRounds = asyncHandler(async (req, res) => {
  const docs = await S.ensureProgress(req.user._id);
  const passMark = await S.getPassMark();
  const rounds = docs.map(p => {
    const meta = S.ROUNDS[p.roundNumber];
    const status = derivedStatus(p);
    return {
      roundNumber: p.roundNumber, displayNumber: meta.displayNumber, key: meta.key, title: meta.title, description: meta.description, page: meta.page,
      difficulty: meta.difficulty,
      status, attempts: p.attempts, latestScore: p.latestScore, bestScore: p.bestScore, isQualified: p.isQualified,
      history: (p.history || []).slice(-5).reverse().map(attempt => ({ score: attempt.score, passed: attempt.passed, at: attempt.at })),
      progress: p.isQualified ? 100 : status === 'in_progress' ? 50 : p.attempts ? 25 : 0
    };
  });
  res.json({ passMark, rounds });
});

exports.getProgress = asyncHandler(async (req, res) => {
  const docs = await S.ensureProgress(req.user._id);
  const passMark = await S.getPassMark();
  res.json({
    passMark,
    progress: docs.map(p => ({
      roundNumber: p.roundNumber, status: derivedStatus(p), attempts: p.attempts, bestScore: p.bestScore,
      latestScore: p.latestScore, isQualified: p.isQualified, history: p.history
    }))
  });
});

exports.startRound = asyncHandler(async (req, res) => {
  const n = S.validRound(req.params.roundId);
  const mode = req.get('x-interview-mode') || (req.body && req.body.mode) || 'complete';
  if (mode !== 'complete' && mode !== 'practice') throw new HttpError(400, 'Interview mode must be complete or practice.');
  const requestedRole = req.body && req.body.role;
  if (n === 4 && requestedRole !== undefined && !ROLE_NAMES.includes(requestedRole)) {
    throw new HttpError(400, 'Choose a supported role for the role-based interview.');
  }
  const settings = await PlatformSettings.get();

  if (mode === 'practice') {
    const existingId = req.get('x-practice-attempt');
    if (existingId) {
      const existing = await PracticeAttempt.findById(existingId);
      if (!existing || String(existing.userId) !== String(req.user._id) || existing.roundNumber !== n) {
        throw new HttpError(404, 'Practice attempt not found.');
      }
      if (existing.completedAt) throw new HttpError(409, 'This practice attempt has ended. Start a new practice attempt.');
      if (!attemptIsActive(existing, n, settings)) throw new HttpError(409, 'This practice attempt expired. Start a new practice attempt.');
      return res.json({
        roundNumber: n, mode, resumed: true, questionCount: existing.activeQuestionIds.length,
        durationSeconds: n === 1 ? limitSeconds(1, settings) : null,
        remainingSeconds: n === 1 ? remainingSeconds(existing, n, settings) : null,
        passMark: settings.passingPercentage, role: existing.role
      });
    }
    let ids = [];
    if (n === 1) {
      const qs = await Question.find({ roundType: 'aptitude', active: true }).select('_id');
      ids = shuffle(qs.map(q => q._id)).slice(0, settings.assessmentSettings.aptitudeQuestionCount);
    } else if (n === 2) {
      const ps = await CodingProblem.find({ active: true }).select('_id');
      ids = shuffle(ps.map(p => p._id)).slice(0, settings.assessmentSettings.codingProblemCount);
    } else ids = await questionIdsForRound(n);
    if (!ids.length) throw new HttpError(503, 'No questions are available for this round yet. Ask the administrator to add some.');
    const role = n === 4 ? requestedRole || (
      ROLE_NAMES.includes(req.user.profile && req.user.profile.preferredRole)
        ? req.user.profile.preferredRole
        : 'Software Developer'
    ) : undefined;
    const attempt = await PracticeAttempt.create({
      userId: req.user._id, roundNumber: n, mode, role, startedAt: new Date(), activeQuestionIds: ids
    });
    return res.json({
      roundNumber: n, mode, practiceAttemptId: attempt._id, resumed: false, questionCount: ids.length,
      durationSeconds: n === 1 ? limitSeconds(1, settings) : null,
      remainingSeconds: n === 1 ? remainingSeconds(attempt, n, settings) : null,
      passMark: settings.passingPercentage, role
    });
  }

  const progress = await S.assertAccess(req.user._id, n);
  let resumed = false;
  if (attemptIsActive(progress, n, settings)) {
    resumed = true;
  } else {
    let ids = [];
    if (n === 1) {
      const qs = await Question.find({ roundType: 'aptitude', active: true }).select('_id');
      ids = shuffle(qs.map(q => q._id)).slice(0, settings.assessmentSettings.aptitudeQuestionCount);
    } else if (n === 2) {
      const ps = await CodingProblem.find({ active: true }).select('_id');
      ids = shuffle(ps.map(p => p._id)).slice(0, settings.assessmentSettings.codingProblemCount);
    } else ids = await questionIdsForRound(n);
    if (!ids.length) throw new HttpError(503, 'No questions are available for this round yet. Ask the administrator to add some.');
    progress.activeQuestionIds = ids;
    progress.savedAnswers = {};
    progress.startedAt = new Date();
    if (n === 4) progress.activeRole = requestedRole || (
      ROLE_NAMES.includes(req.user.profile && req.user.profile.preferredRole)
        ? req.user.profile.preferredRole
        : 'Software Developer'
    );
    if (!progress.isQualified) progress.status = 'in_progress';
    progress.updatedAt = new Date();
    await progress.save();
  }
  res.json({
    roundNumber: n, resumed, questionCount: progress.activeQuestionIds.length,
    mode,
    durationSeconds: n === 1 ? limitSeconds(1, settings) : null,
    remainingSeconds: n === 1 ? remainingSeconds(progress, n, settings) : null,
    passMark: settings.passingPercentage,
    role: n === 4 ? (progress.activeRole || 'Software Developer') : undefined,
    executionMode: n === 2 ? code.mode() : undefined
  });
});
