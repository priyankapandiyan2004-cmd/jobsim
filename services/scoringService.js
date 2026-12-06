// Central place for pass/fail, unlocking and progress rules.
// Every protected round API calls these functions, so the browser can never unlock a round.
const RoundProgress = require('../models/RoundProgress');
const PlatformSettings = require('../models/PlatformSettings');
const { HttpError } = require('../middleware/errorHandler');

const ROUNDS = {
  1: { key: 'aptitude', title: 'Aptitude Round', page: 'aptitude.html', description: 'Timed test on quantitative, logical and verbal ability.' },
  2: { key: 'coding', title: 'Technical / Coding Round', page: 'coding.html', description: 'Solve programming problems in Java, JavaScript or Python.' },
  3: { key: 'technical', title: 'Technical Interview', page: 'technical.html', description: 'Answer HTML, CSS, JavaScript, Java, SQL, DBMS and OOP questions.' },
  4: { key: 'hr', title: 'HR Interview', page: 'hr.html', description: 'Practise common HR questions and get communication feedback.' }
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

// Make sure the four progress documents exist and statuses agree with qualification.
async function ensureProgress(userId) {
  let docs = await RoundProgress.find({ userId }).sort({ roundNumber: 1 });
  if (docs.length < 4) {
    for (let n = 1; n <= 4; n++) {
      if (!docs.find(d => d.roundNumber === n)) {
        try {
          await RoundProgress.create({ userId, roundNumber: n, status: n === 1 ? 'unlocked' : 'locked' });
        } catch (e) { if (e.code !== 11000) throw e; }
      }
    }
    docs = await RoundProgress.find({ userId }).sort({ roundNumber: 1 });
  }
  // Unlock any round whose previous round is qualified
  for (let i = 1; i < 4; i++) {
    if (docs[i].status === 'locked' && docs[i - 1].isQualified) {
      docs[i].status = 'unlocked';
      await docs[i].save();
    }
  }
  return docs;
}

// Throws unless the user has qualified in every earlier round.
async function assertAccess(userId, n) {
  n = validRound(n);
  const docs = await ensureProgress(userId);
  for (let i = 0; i < n - 1; i++) {
    if (!docs[i].isQualified) {
      throw new HttpError(403, `Round ${n} is locked. Pass Round ${i + 1} (${ROUNDS[i + 1].title}) first.`);
    }
  }
  return docs[n - 1];
}

// Record a finished attempt, update status and unlock the next round when passed.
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
  progress.updatedAt = new Date();
  await progress.save();
  if (passed && n < 4) {
    await RoundProgress.updateOne({ userId, roundNumber: n + 1, status: 'locked' }, { status: 'unlocked' });
  }
  return { passed, passMark, percentage: pct, progress };
}

function performanceLabel(pct) {
  if (pct >= 80) return 'Excellent';
  if (pct >= 60) return 'Good';
  if (pct >= 40) return 'Average';
  return 'Needs Improvement';
}

module.exports = { ROUNDS, round2, getPassMark, validRound, ensureProgress, assertAccess, recordAttempt, performanceLabel };
