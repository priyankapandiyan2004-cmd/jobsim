const Result = require('../models/Result');
const { asyncHandler } = require('../middleware/errorHandler');
const S = require('../services/scoringService');
const { derivedStatus } = require('./roundController');

exports.stats = asyncHandler(async (req, res) => {
  const docs = await S.ensureProgress(req.user._id);
  const passMark = await S.getPassMark();
  const completedRounds = docs.filter(d => d.isQualified).length;
  const attempted = docs.filter(d => d.attempts > 0);
  const averageScore = attempted.length ? S.round2(attempted.reduce((s, d) => s + d.bestScore, 0) / attempted.length) : 0;
  const assessmentsCompleted = await Result.countDocuments({ userId: req.user._id, kind: 'round' });
  const latest = await Result.findOne({ userId: req.user._id, kind: 'round' }).sort({ completedAt: -1 }).select('roundNumber roundName percentage passed completedAt');
  const current = docs.find(d => !d.isQualified);
  let readiness = 'Not started';
  if (completedRounds === 4) readiness = 'Placement ready';
  else if (assessmentsCompleted > 0) readiness = `In progress: Round ${current.roundNumber} of 4`;
  res.json({
    user: { fullName: req.user.fullName },
    passMark, completedRounds, totalRounds: 4,
    overallProgress: completedRounds * 25,
    averageScore, assessmentsCompleted, latestAssessment: latest, readiness,
    allPassed: completedRounds === 4,
    rounds: docs.map(p => ({ roundNumber: p.roundNumber, status: derivedStatus(p), bestScore: p.bestScore, latestScore: p.latestScore, attempts: p.attempts })),
    scoreChart: docs.map(p => ({ label: S.ROUNDS[p.roundNumber].key, best: p.bestScore, latest: p.latestScore }))
  });
});

exports.activity = asyncHandler(async (req, res) => {
  const items = await Result.find({ userId: req.user._id, kind: 'round' })
    .sort({ completedAt: -1 }).limit(10).select('roundNumber roundName percentage passed completedAt');
  res.json({ activity: items });
});
