const Question = require('../models/Question');
const CodingProblem = require('../models/CodingProblem');
const PlatformSettings = require('../models/PlatformSettings');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const S = require('../services/scoringService');
const code = require('../services/codeExecutionService');

const GRACE_SECONDS = 30;
const OTHER_ROUNDS_MAX_MINUTES = 180;

function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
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

// Used by question/problem endpoints: returns progress + settings, or throws if the round is locked or not started
exports.requireActiveAttempt = async function (userId, n) {
  const progress = await S.assertAccess(userId, n);
  const settings = await PlatformSettings.get();
  if (!attemptIsActive(progress, n, settings)) {
    throw new HttpError(409, 'No active attempt (it may have expired). Start the round again.');
  }
  return { progress, settings };
};

exports.listRounds = asyncHandler(async (req, res) => {
  const docs = await S.ensureProgress(req.user._id);
  const passMark = await S.getPassMark();
  const rounds = docs.map(p => {
    const meta = S.ROUNDS[p.roundNumber];
    const status = derivedStatus(p);
    return {
      roundNumber: p.roundNumber, key: meta.key, title: meta.title, description: meta.description, page: meta.page,
      status, attempts: p.attempts, latestScore: p.latestScore, bestScore: p.bestScore, isQualified: p.isQualified,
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
  const progress = await S.assertAccess(req.user._id, n);   // backend decides if the round is unlocked
  const settings = await PlatformSettings.get();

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
    } else {
      const qs = await Question.find({ roundType: n === 3 ? 'technical' : 'hr', active: true }).sort({ _id: 1 }).select('_id');
      ids = qs.map(q => q._id);
    }
    if (!ids.length) throw new HttpError(503, 'No questions are available for this round yet. Ask the administrator to add some.');
    progress.activeQuestionIds = ids;
    progress.startedAt = new Date();
    if (!progress.isQualified) progress.status = 'in_progress';
    progress.updatedAt = new Date();
    await progress.save();
  }
  res.json({
    roundNumber: n, resumed, questionCount: progress.activeQuestionIds.length,
    durationSeconds: n === 1 ? limitSeconds(1, settings) : null,
    remainingSeconds: n === 1 ? remainingSeconds(progress, n, settings) : null,
    passMark: settings.passingPercentage,
    executionMode: n === 2 ? code.mode() : undefined
  });
});
