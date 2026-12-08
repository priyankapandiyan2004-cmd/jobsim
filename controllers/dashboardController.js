const Result = require('../models/Result');
const { asyncHandler } = require('../middleware/errorHandler');
const S = require('../services/scoringService');
const { derivedStatus } = require('./roundController');
const P = require('../services/performanceService');

exports.stats = asyncHandler(async (req, res) => {
  const docs = await S.ensureProgress(req.user._id);
  const passMark = await S.getPassMark();
  const completedRounds = docs.filter(d => d.attempts > 0).length;
  const passedRounds = docs.filter(d => d.isQualified).length;
  const attempted = docs.filter(d => d.attempts > 0);
  const averageScore = attempted.length ? S.round2(attempted.reduce((s, d) => s + d.bestScore, 0) / attempted.length) : 0;
  const assessmentsCompleted = await Result.countDocuments({ userId: req.user._id, kind: 'round', mode: { $ne: 'practice' } });
  const practiceAssessments = await Result.countDocuments({ userId: req.user._id, kind: 'round', mode: 'practice' });
  const latest = await Result.findOne({ userId: req.user._id, kind: 'round', mode: { $ne: 'practice' } }).sort({ completedAt: -1 }).select('roundNumber roundName percentage passed completedAt');
  let readiness = 'Not started';
  if (passedRounds === 4) readiness = 'Placement ready';
  else if (completedRounds > 0) readiness = `${completedRounds} of 4 rounds attempted`;
  res.json({
    user: { fullName: req.user.fullName },
    passMark, completedRounds, passedRounds, totalRounds: 4, practiceAssessments,
    overallProgress: completedRounds * 25,
    averageScore, assessmentsCompleted, latestAssessment: latest, readiness,
    allPassed: passedRounds === 4,
    rounds: docs.map(p => ({ roundNumber: p.roundNumber, status: derivedStatus(p), bestScore: p.bestScore, latestScore: p.latestScore, attempts: p.attempts })),
    scoreChart: docs.map(p => ({ label: S.ROUNDS[p.roundNumber].key, best: p.bestScore, latest: p.latestScore }))
  });
});

exports.activity = asyncHandler(async (req, res) => {
  const items = await Result.find({ userId: req.user._id, kind: 'round', mode: { $ne: 'practice' } })
    .sort({ completedAt: -1 }).limit(10).select('roundNumber roundName percentage passed completedAt');
  res.json({ activity: items.map(result => ({
    roundNumber: result.roundNumber,
    roundName: S.ROUNDS[result.roundNumber].title,
    percentage: result.percentage,
    passed: result.passed,
    completedAt: result.completedAt
  })) });
});

exports.performance = asyncHandler(async (req, res) => {
  const results = await Result.find({ userId: req.user._id, kind: 'round', mode: { $ne: 'practice' } }).sort({ completedAt: -1 });
  const best = {};
  results.forEach(result => {
    if (!best[result.roundNumber] || result.percentage > best[result.roundNumber].percentage) best[result.roundNumber] = result;
  });
  const roundScores = {
    aptitude: best[1] ? best[1].percentage : null,
    coding: best[2] ? best[2].percentage : null,
    technical: best[3] ? best[3].percentage : null,
    hr: best[4] ? best[4].percentage : null
  };
  const analysis = P.analyze(results, roundScores);
  res.json({
    roundScores,
    skills: analysis.skills,
    strongestSkill: analysis.strongestSkill,
    weakestSkill: analysis.weakestSkill,
    strongestTechnical: analysis.strongestTechnical,
    weakestTechnical: analysis.weakestTechnical,
    bestRound: analysis.bestRound,
    overallPercentage: analysis.overallPercentage,
    readiness: analysis.readiness,
    roleRecommendations: analysis.roleRecommendations.slice(0, 4)
  });
});
