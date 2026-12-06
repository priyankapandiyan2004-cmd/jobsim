const Result = require('../models/Result');
const User = require('../models/User');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const S = require('../services/scoringService');

exports.history = asyncHandler(async (req, res) => {
  const items = await Result.find({ userId: req.user._id, kind: 'round' })
    .sort({ completedAt: -1 }).select('roundNumber roundName percentage passed passMark completedAt details.performance');
  res.json({ results: items.map(r => ({ id: r._id, roundNumber: r.roundNumber, roundName: r.roundName, percentage: r.percentage, passed: r.passed, passMark: r.passMark, performance: S.performanceLabel(r.percentage), completedAt: r.completedAt })) });
});

// Only the owner can open a result (admins use /api/admin routes)
exports.getOne = asyncHandler(async (req, res) => {
  const r = await Result.findById(req.params.id);
  if (!r || String(r.userId) !== String(req.user._id)) throw new HttpError(404, 'Result not found');
  res.json({ result: r });
});

exports.final = asyncHandler(async (req, res) => {
  const docs = await S.ensureProgress(req.user._id);
  const missing = docs.filter(d => !d.isQualified).map(d => d.roundNumber);
  if (missing.length) {
    throw new HttpError(403, `The final report unlocks after you pass all four rounds. Still pending: Round ${missing.join(', ')}.`, { pendingRounds: missing });
  }
  const best = n => docs[n - 1].bestScore;
  const roundScores = { aptitude: best(1), coding: best(2), technical: best(3), hr: best(4) };
  const overall = S.round2((roundScores.aptitude + roundScores.coding + roundScores.technical + roundScores.hr) / 4);

  // Pull the latest saved result of each round to derive strengths / improvements from real data
  const latest = {};
  for (const n of [1, 2, 3, 4]) {
    latest[n] = await Result.findOne({ userId: req.user._id, kind: 'round', roundNumber: n }).sort({ completedAt: -1 });
  }
  const strengths = [], improvements = [];
  const names = { 1: 'Aptitude', 2: 'Coding', 3: 'Technical interview', 4: 'HR interview' };
  [1, 2, 3, 4].forEach(n => {
    const s = best(n);
    if (s >= 75) strengths.push(`${names[n]}: strong score of ${s}%`);
    else if (s < 65) improvements.push(`${names[n]}: only ${s}%; keep practising to build margin above the pass mark`);
  });
  const apt = latest[1] && latest[1].details && latest[1].details.byCategory;
  if (apt) Object.entries(apt).forEach(([c, v]) => {
    const p = Math.round((v.correct / v.total) * 100);
    if (p >= 75) strengths.push(`Aptitude - ${c} (${p}%)`);
    else if (p < 50) improvements.push(`Aptitude - ${c} (${p}%)`);
  });
  const tech = latest[3] && latest[3].details;
  if (tech) {
    (tech.strengths || []).forEach(x => strengths.push(`Technical interview - ${x}`));
    (tech.improvements || []).forEach(x => improvements.push(`Technical interview - ${x}`));
    if ((tech.missingConcepts || []).length) improvements.push(`Revise concepts: ${tech.missingConcepts.slice(0, 5).join(', ')}`);
  }
  const hr = latest[4] && latest[4].details;
  if (hr) (hr.improvements || []).forEach(x => improvements.push(`HR interview - ${x}`));
  const notes = [];
  if (latest[2] && latest[2].details && latest[2].details.executionMode === 'demo') {
    notes.push('Note: the coding round was checked in DEMO mode (code was not executed), so the coding score is indicative only.');
  }
  const method3 = tech && tech.evaluationMethod, method4 = hr && hr.evaluationMethod;
  notes.push(`Interview answers were evaluated by: ${method3 === 'ai' ? 'AI' : 'rubric'} (technical), ${method4 === 'ai' ? 'AI' : 'rubric'} (HR).`);

  const label = S.performanceLabel(overall);
  const finalFeedback = `You passed all four placement rounds with an overall score of ${overall}% (${label}). ` +
    (improvements.length ? 'Focus your revision on the improvement areas listed above before real interviews. ' : 'Keep practising to stay consistent. ') +
    'This report reflects practice-test performance only and is not a placement guarantee. ' + notes.join(' ');

  const completedAt = new Date(Math.max(...docs.map(d => d.updatedAt.getTime())));
  const doc = await Result.findOneAndUpdate(
    { userId: req.user._id, kind: 'final' },
    { userId: req.user._id, kind: 'final', roundName: 'Final placement report', roundScores, overallPercentage: overall, percentage: overall, passed: true, qualificationStatus: 'Qualified', strengths: strengths.slice(0, 10), improvements: improvements.slice(0, 10), finalFeedback, completedAt },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  res.json({
    report: {
      id: doc._id, studentName: req.user.fullName, email: req.user.email, completedAt: doc.completedAt,
      roundScores, overallPercentage: overall, performance: label, totalRoundsCompleted: 4,
      qualificationStatus: doc.qualificationStatus, strengths: doc.strengths, improvements: doc.improvements, finalFeedback: doc.finalFeedback,
      attempts: docs.map(d => d.attempts)
    }
  });
});
