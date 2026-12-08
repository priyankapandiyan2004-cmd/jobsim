// Central place for pass/fail and progress rules.
const RoundProgress = require('../models/RoundProgress');
const PlatformSettings = require('../models/PlatformSettings');
const { HttpError } = require('../middleware/errorHandler');

const ROUNDS = {
  1: { key: 'aptitude', displayNumber: 1, title: 'Aptitude Round', page: 'aptitude.html', description: 'Timed test on quantitative, logical and verbal ability.', difficulty: 'Mixed' },
  2: { key: 'coding', displayNumber: 3, title: 'Programming Round', page: 'coding.html', description: 'Solve programming problems in Java, JavaScript or Python.', difficulty: 'Beginner to intermediate' },
  3: { key: 'technical', displayNumber: 2, title: 'Technical Interview', page: 'technical.html', description: 'Answer technical interview questions and explain core concepts.', difficulty: 'Intermediate' },
  4: { key: 'hr', displayNumber: 4, title: 'HR Interview', page: 'hr.html', description: 'Join Maya for a voice-led HR interview tailored to your selected role.', difficulty: 'Intermediate' }
};

const round2 = n => Math.round(n * 100) / 100;

async function getPassMark() {
  const s = await PlatformSettings.get();
  return s.passingPercentage;
}

function validRound(n) {
  n = Number(n);
  if (!Number.isInteger(n) || n < 1 || n > 4) throw new HttpError(400, 'Round must be 1, 2, 3 or 4');
  return n;
}

// Make sure the four progress documents exist and migrate any legacy locked status.
async function ensureProgress(userId) {
  let docs = await RoundProgress.find({ userId }).sort({ roundNumber: 1 });
  if (docs.length < 4) {
    for (let n = 1; n <= 4; n++) {
      if (!docs.find(d => d.roundNumber === n)) {
        try {
          await RoundProgress.create({ userId, roundNumber: n, status: 'unlocked' });
        } catch (e) { if (e.code !== 11000) throw e; }
      }
    }
    docs = await RoundProgress.find({ userId }).sort({ roundNumber: 1 });
  }
  for (const progress of docs) {
    if (progress.status === 'locked') {
      progress.status = progress.isQualified ? 'passed' : 'unlocked';
      await progress.save();
    }
  }
  return docs;
}

// Retained as the shared progress lookup used by protected round APIs.
async function assertAccess(userId, n) {
  n = validRound(n);
  const docs = await ensureProgress(userId);
  return docs[n - 1];
}

// Record a finished attempt without changing access to any other round.
async function recordAttempt(userId, n, percentage) {
  const passMark = await getPassMark();
  const pct = round2(percentage);
  const passed = pct >= passMark;
  const progress = await RoundProgress.findOne({ userId, roundNumber: n });
  progress.attempts += 1;
  progress.latestScore = pct;
  progress.bestScore = Math.max(progress.bestScore, pct);
  progress.history.push({ score: pct, passed });
  if (passed) progress.isQualified = true;
  progress.status = progress.isQualified ? 'passed' : 'failed';
  progress.startedAt = undefined;
  progress.activeQuestionIds = [];
  progress.activeRole = undefined;
  progress.savedAnswers = {};
  progress.updatedAt = new Date();
  await progress.save();
  return { passed, passMark, percentage: pct, progress };
}

function performanceLabel(pct) {
  if (pct >= 80) return 'Excellent';
  if (pct >= 60) return 'Good';
  if (pct >= 40) return 'Average';
  return 'Needs Improvement';
}

module.exports = { ROUNDS, round2, getPassMark, validRound, ensureProgress, assertAccess, recordAttempt, performanceLabel };
