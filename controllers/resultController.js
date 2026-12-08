const Result = require('../models/Result');
const User = require('../models/User');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const S = require('../services/scoringService');
const P = require('../services/performanceService');

exports.history = asyncHandler(async (req, res) => {
  const items = await Result.find({ userId: req.user._id, kind: 'round', mode: { $ne: 'practice' } })
    .sort({ completedAt: -1 }).select('roundNumber roundName percentage passed passMark completedAt details.performance');
  res.json({ results: items.map(r => ({ id: r._id, roundNumber: r.roundNumber, displayRoundNumber: S.ROUNDS[r.roundNumber].displayNumber, roundName: S.ROUNDS[r.roundNumber].title, percentage: r.percentage, passed: r.passed, passMark: r.passMark, performance: S.performanceLabel(r.percentage), completedAt: r.completedAt })) });
});

exports.practiceHistory = asyncHandler(async (req, res) => {
  const items = await Result.find({ userId: req.user._id, kind: 'round', mode: 'practice' })
    .sort({ completedAt: -1 }).select('roundNumber roundName percentage passed passMark completedAt details.performance details.role');
  res.json({ results: items.map(result => ({
    id: result._id, roundNumber: result.roundNumber, displayRoundNumber: S.ROUNDS[result.roundNumber].displayNumber, roundName: S.ROUNDS[result.roundNumber].title,
    percentage: result.percentage, passed: result.passed, passMark: result.passMark,
    role: result.details && result.details.role,
    performance: S.performanceLabel(result.percentage), completedAt: result.completedAt
  })) });
});

// Only the owner can open a result (admins use /api/admin routes)
exports.getOne = asyncHandler(async (req, res) => {
  const r = await Result.findById(req.params.id);
  if (!r || String(r.userId) !== String(req.user._id)) throw new HttpError(404, 'Result not found');
  const result = r.toObject ? r.toObject() : { ...r };
  if (result.kind === 'round' && S.ROUNDS[result.roundNumber]) {
    result.roundName = S.ROUNDS[result.roundNumber].title;
    result.displayRoundNumber = S.ROUNDS[result.roundNumber].displayNumber;
  }
  res.json({ result });
});

exports.final = asyncHandler(async (req, res) => {
  const docs = await S.ensureProgress(req.user._id);
  const missing = docs.filter(d => !d.isQualified).map(d => S.ROUNDS[d.roundNumber].displayNumber);
  if (missing.length) {
    throw new HttpError(403, `The final report is available after you pass all four rounds. Still pending: Round ${missing.join(', ')}.`, { pendingRounds: missing });
  }
  const best = n => docs[n - 1].bestScore;
  const roundScores = { aptitude: best(1), coding: best(2), technical: best(3), hr: best(4) };
  const overall = S.round2((roundScores.aptitude + roundScores.coding + roundScores.technical + roundScores.hr) / 4);
  const results = await Result.find({ userId: req.user._id, kind: 'round', mode: { $ne: 'practice' } }).sort({ completedAt: -1 });
  const analysis = P.analyze(results, roundScores);
  const latest = {};
  results.forEach(result => {
    if (!latest[result.roundNumber] || new Date(result.completedAt) > new Date(latest[result.roundNumber].completedAt)) latest[result.roundNumber] = result;
  });
  const strengths = analysis.skills.filter(skill => skill.score >= 75).slice(0, 6)
    .map(skill => `${skill.name} (${skill.score}%)`);
  const improvements = analysis.skills.filter(skill => skill.score < 60).slice(0, 6)
    .map(skill => `${skill.name} (${skill.score}%)`);
  if (!strengths.length && overall >= 60) strengths.push(`Consistent performance across all four rounds (${overall}%).`);
  if (!improvements.length && overall < 80) improvements.push('Continue practising timed assessments and explain technical decisions with concrete examples.');
  const notes = [];
  if (latest[2] && latest[2].details && latest[2].details.executionMode === 'demo') {
    notes.push('Note: the coding round was checked in DEMO mode (code was not executed), so the coding score is indicative only.');
  }
  const method3 = latest[3] && latest[3].details && latest[3].details.evaluationMethod;
  const method4 = latest[4] && latest[4].details && latest[4].details.evaluationMethod;
  notes.push(`Interview answers were evaluated by: ${method3 === 'ai' ? 'AI' : 'answer-based rubric'} (technical interview), ${method4 === 'ai' ? 'AI' : 'answer-based rubric'} (Maya HR interview).`);
  const recommendedRole = analysis.roleRecommendations[0];
  const label = S.performanceLabel(overall);
  const finalFeedback = `You passed all four rounds with an overall score of ${overall}% (${label}). ` +
    `${analysis.strongestTechnical ? `Your strongest technical subject is ${analysis.strongestTechnical.name} at ${analysis.strongestTechnical.score}%. ` : ''}` +
    `${analysis.weakestTechnical ? `Your most important technical improvement area is ${analysis.weakestTechnical.name} at ${analysis.weakestTechnical.score}%. ` : ''}` +
    `${recommendedRole ? `Your current strongest role match is ${recommendedRole.role} (${recommendedRole.matchScore}%). ` : ''}` +
    (improvements.length ? 'Use the personalized learning roadmap to focus your next practice sessions. ' : 'Keep practising to stay consistent. ') +
    'This report reflects practice-test performance only and is not a placement guarantee. ' + notes.join(' ');

  const completedAt = new Date(Math.max(...docs.map(d => d.updatedAt.getTime())));
  const reportDetails = {
    skills: analysis.skills,
    strongestTechnical: analysis.strongestTechnical,
    weakestTechnical: analysis.weakestTechnical,
    bestRound: analysis.bestRound,
    readiness: analysis.readiness,
    roleRecommendations: analysis.roleRecommendations,
    learningRoadmap: analysis.learningRoadmap
  };
  const doc = await Result.findOneAndUpdate(
    { userId: req.user._id, kind: 'final' },
    { userId: req.user._id, kind: 'final', roundName: 'Final placement report', roundScores, overallPercentage: overall, percentage: overall, passed: true, qualificationStatus: 'Qualified', strengths: strengths.slice(0, 10), improvements: improvements.slice(0, 10), finalFeedback, details: reportDetails, completedAt },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  res.json({
    report: {
      id: doc._id, studentName: req.user.fullName, email: req.user.email, completedAt: doc.completedAt,
      roundScores, overallPercentage: overall, performance: label, totalRoundsCompleted: 4,
      qualificationStatus: doc.qualificationStatus, strengths: doc.strengths, improvements: doc.improvements, finalFeedback: doc.finalFeedback,
      skills: reportDetails.skills,
      strongestTechnical: reportDetails.strongestTechnical,
      weakestTechnical: reportDetails.weakestTechnical,
      bestRound: reportDetails.bestRound,
      readiness: reportDetails.readiness,
      roleRecommendations: reportDetails.roleRecommendations,
      learningRoadmap: reportDetails.learningRoadmap,
      attempts: docs.map(d => d.attempts)
    }
  });
});
