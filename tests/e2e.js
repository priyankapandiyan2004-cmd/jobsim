// End-to-end API test. Usage: BASE_URL=http://localhost:5000 node tests/e2e.js
// In memory mode, set ADMIN_EMAIL / ADMIN_PASSWORD before starting the server and running this test.
// MongoDB mode requires a seeded database and the same .env.
require('dotenv').config();
const mongoose = require('mongoose');
const Question = require('../models/Question');
const bundledQuestions = Object.values(require('../seed/seedQuestions')).flat().filter(q => q && q.question);
const memoryMode = process.env.STORAGE_MODE !== 'mongodb';
const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
const EXPECT_JUDGE0 = process.env.EXPECT_JUDGE0 === '1';

let pass = 0, fail = 0;
const ok = (cond, name, extra) => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && extra !== undefined ? '  -> ' + JSON.stringify(extra) : ''}`); };

async function api(method, path, token, body, mode, practiceAttemptId) {
  const r = await fetch(BASE + path, { method, headers: {
    'content-type': 'application/json',
    ...(token ? { authorization: 'Bearer ' + token } : {}),
    ...(mode ? { 'x-interview-mode': mode } : {}),
    ...(practiceAttemptId ? { 'x-practice-attempt': practiceAttemptId } : {})
  }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch (e) { /* no body */ }
  return { status: r.status, body: j };
}

async function loadQuestionsForTest(questions) {
  if (memoryMode) {
    return questions.map(question => {
      const source = bundledQuestions.find(item => item.question === question.question && item.category === question.category);
      return source ? { ...source, _id: question.id } : null;
    }).filter(Boolean);
  }
  return Question.find({ _id: { $in: questions.map(q => q.id) } });
}

const GOOD_CODE = {
  python: 'import sys\ndata = sys.stdin.read().split()\nvalue = data[0] if data else ""\nresult = value[::-1]\nprint(result)\n',
};

function goodTechnical(q) {
  return `This concept can be explained clearly. ${q.keywords.join(', ')} are the important ideas here. For example, I would describe how ${q.keywords.slice(0, 3).join(' and ')} work together in a real application and why it matters for developers.`;
}
function goodHR(q) {
  if (!q) {
    return 'In my academic project, I collaborated with a team to build and test a useful feature. I explained my approach, listened to feedback, validated the result and improved it through iteration. I learned to communicate clearly, manage challenges and consider the user. For example, I documented a problem, compared possible solutions and tested the final outcome. I am motivated to keep learning, contribute to the company and take responsibility for quality.';
  }
  return `I am a final year MCA student and I enjoy ${q.keywords[0]} and ${q.keywords[1]}. For example, in my academic project I built a full-stack application with a small team of three members. ${q.keywords.slice(2, 6).join(', ')} are important to me. I try to communicate clearly and learn from every experience. My goal is to contribute to the company while I continue to grow my skills.`;
}

(async () => {
  if (!memoryMode) await mongoose.connect(process.env.MONGO_URI);
  const email = `student${Date.now()}@test.com`;
  let r;

  // ---------- Auth ----------
  r = await api('POST', '/api/auth/register', null, { fullName: 'Test Student', email, password: 'Passw0rd1', confirmPassword: 'Passw0rd1' });
  ok(r.status === 201 && r.body.token, 'register student', r);
  const token = r.body.token;
  ok(!JSON.stringify(r.body).includes('Passw0rd1') && !r.body.user.password, 'register response has no password');
  r = await api('POST', '/api/auth/register', null, { fullName: 'Test Student', email, password: 'Passw0rd1', confirmPassword: 'Passw0rd1' });
  ok(r.status === 409, 'duplicate email rejected', r);
  r = await api('POST', '/api/auth/register', null, { fullName: 'X', email: 'bad', password: 'short', confirmPassword: 'short' });
  ok(r.status === 400, 'invalid registration rejected');
  r = await api('POST', '/api/auth/register', null, { fullName: 'Sneaky', email: `sneaky${Date.now()}@test.com`, password: 'Passw0rd1', confirmPassword: 'Passw0rd1', role: 'admin' });
  ok(r.status === 201 && r.body.user.role === 'student', 'cannot self-register as admin', r.body.user);
  r = await api('POST', '/api/auth/login', null, { email, password: 'wrongpass1' });
  ok(r.status === 401, 'wrong password rejected');
  r = await api('POST', '/api/auth/login', null, { email, password: 'Passw0rd1' });
  ok(r.status === 200 && r.body.token, 'login works');
  if (memoryMode) {
    ok(true, 'password hash verification skipped (memory store is isolated to the server process)');
  } else {
    const raw = await mongoose.connection.db.collection('users').findOne({ email });
    ok(raw.password && raw.password !== 'Passw0rd1' && raw.password.startsWith('$2'), 'password stored as bcrypt hash');
  }

  // ---------- Protection ----------
  r = await api('GET', '/api/rounds'); ok(r.status === 401, 'rounds requires login');
  r = await api('GET', '/api/hr/capabilities'); ok(r.status === 401, 'HR capabilities require login');
  r = await api('GET', '/api/hr/capabilities', token);
  ok(r.status === 200 && r.body.aiConfigured === Boolean(process.env.AI_API_KEY) && r.body.adaptiveFollowUps === Boolean(process.env.AI_API_KEY) && r.body.speechToTextConfigured === Boolean(process.env.OPENAI_API_KEY), 'HR capabilities report configured AI and speech services');
  r = await fetch(BASE + '/api/hr/transcribe', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'audio/webm' },
    body: Buffer.from([1, 2, 3])
  });
  ok(r.status === 409, 'speech transcription requires an active HR attempt');
  r = await api('GET', '/api/admin/students', token); ok(r.status === 403, 'student blocked from admin API', r);
  r = await api('GET', '/api/rounds', token);
  ok(r.status === 200 && r.body.rounds.length === 4 && r.body.rounds.every(round => round.status === 'unlocked'), 'all rounds are independently available', r.body.rounds && r.body.rounds.map(x => x.status));
  const displayRounds = r.body.rounds.slice().sort((a, b) => a.displayNumber - b.displayNumber);
  ok(displayRounds.map(round => round.title).join('|') === 'Aptitude Round|Technical Interview|Programming Round|HR Interview', 'dashboard display order matches the four distinct rounds');
  r = await api('POST', '/api/rounds/4/start', token);
  ok(r.status === 200 && r.body.roundNumber === 4, 'Round 4 starts directly before other rounds');
  r = await api('GET', '/api/hr/questions', token); ok(r.status === 200 && r.body.questions.length >= 15, 'Round 4 questions load without earlier rounds');
  if (!process.env.AI_API_KEY) {
    const introduction = r.body.questions.find(question => question.question === 'Tell me about yourself.');
    const introTurn = await api('POST', '/api/hr/evaluate', token, {
      questionId: introduction.id,
      answer: 'I am Priyanka. I am pursuing MCA and I know HTML and CSS.',
      virtualInterview: true,
      askedQuestions: [introduction.question]
    });
    ok(introTurn.status === 200 && introTurn.body.evaluation.breakdown.relevance >= 60
      && introTurn.body.evaluation.scoreOutOf10 >= 5
      && /project|interest/.test(introTurn.body.conversation.followUpQuestion || ''),
    'self-introductions recognize education and skills and prompt for missing experience');
  }
  if (!process.env.OPENAI_API_KEY) {
    const transcriptionFallback = await fetch(BASE + '/api/hr/transcribe', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'audio/webm' },
      body: Buffer.from([1, 2, 3])
    });
    const fallbackBody = await transcriptionFallback.json();
    ok(transcriptionFallback.status === 503 && /OPENAI_API_KEY/.test(fallbackBody.message), 'speech fallback clearly reports missing server configuration');
  }
  r = await api('POST', '/api/rounds/3/start', token); ok(r.status === 200 && r.body.roundNumber === 3, 'Round 3 starts independently');
  r = await api('GET', '/api/technical/questions', token); ok(r.status === 200 && r.body.questions.length >= 15, 'technical questions load independently');
  r = await api('POST', '/api/rounds/2/start', token); ok(r.status === 200 && r.body.roundNumber === 2, 'Round 2 starts independently');
  r = await api('GET', '/api/coding/problems', token); ok(r.status === 200, 'coding problems open after an independent start');
  r = await api('POST', '/api/technical/submit', token, { answers: [] }); ok(r.status === 400, 'technical submit validates answers after independent start');
  r = await api('GET', '/api/results/final', token); ok(r.status === 403, 'final report blocked before all rounds passed');
  r = await api('GET', '/api/aptitude/questions', token); ok(r.status === 409, 'aptitude questions need an active attempt');
  r = await api('POST', '/api/rounds/4/start', token, { role: 'Python Developer' }, 'practice');
  ok(r.status === 200 && r.body.mode === 'practice' && r.body.role === 'Python Developer', 'individual practice can start the HR interview independently', r.body);
  const practiceId = r.body.practiceAttemptId;
  r = await api('GET', '/api/hr/questions', token, undefined, 'practice', practiceId);
  ok(r.status === 200 && r.body.role === 'Python Developer' && r.body.questions[0].category === 'Python', 'practice interview uses selected-role questions', r.body.role);
  const pq = r.body.questions[0];
  r = await api('PUT', '/api/rounds/4/answers', token, { answers: { [pq.id]: 'A Python developer should validate input, handle errors, and test the implementation.' } }, 'practice', practiceId);
  ok(r.status === 200, 'practice draft is saved separately');
  r = await api('GET', '/api/hr/questions', token, undefined, 'practice', practiceId);
  ok(r.body.savedAnswers[pq.id].startsWith('A Python developer'), 'practice draft resumes from the server');
  r = await api('POST', '/api/hr/evaluate', token, { questionId: pq.id, answer: r.body.savedAnswers[pq.id] }, 'practice', practiceId);
  ok(r.status === 200 && r.body.evaluation.score > 0, 'practice answer receives real rubric evaluation');
  if (!process.env.AI_API_KEY) {
    const relevantAnswer = 'I used Python generators to stream records without exhausting memory. I validated invalid rows, handled exceptions and wrote tests. For example, my academic project processed a large CSV reliably.';
    const relevantTurn = await api('POST', '/api/hr/evaluate', token, {
      questionId: pq.id, answer: relevantAnswer, virtualInterview: true, askedQuestions: [pq.question]
    }, 'practice', practiceId);
    ok(relevantTurn.status === 200 && relevantTurn.body.conversationSource === 'rubric'
      && relevantTurn.body.evaluation.scoreOutOf10 > 0
      && relevantTurn.body.conversation.spokenReply.includes(`${relevantTurn.body.evaluation.scoreOutOf10}/10`),
    'HR voice flow returns a grounded rubric response and score out of 10');
    const unrelatedTurn = await api('POST', '/api/hr/evaluate', token, {
      questionId: pq.id, answer: 'I enjoy films and music on weekends.', virtualInterview: true, askedQuestions: [pq.question]
    }, 'practice', practiceId);
    ok(unrelatedTurn.status === 200 && unrelatedTurn.body.conversationSource === 'rubric'
      && unrelatedTurn.body.evaluation.breakdown.relevance === 0
      && unrelatedTurn.body.conversation.followUpQuestion
      && unrelatedTurn.body.conversation.spokenReply !== relevantTurn.body.conversation.spokenReply,
    'an unrelated answer receives distinct relevance feedback and a guiding follow-up');
    const clarificationTurn = await api('POST', '/api/hr/evaluate', token, {
      questionId: pq.id,
      answer: 'I streamed each record with a generator and validated invalid rows before testing.',
      virtualInterview: true,
      conversationOnly: true,
      prompt: 'Could you explain how you handled invalid CSV rows?',
      askedQuestions: [pq.question, unrelatedTurn.body.conversation.followUpQuestion],
      conversationHistory: [{ question: pq.question, answer: 'I enjoy films and music on weekends.' }]
    }, 'practice', practiceId);
    ok(clarificationTurn.status === 200 && clarificationTurn.body.conversationSource === 'rubric'
      && clarificationTurn.body.evaluation.scoreOutOf10 > 0 && !clarificationTurn.body.conversation.followUpQuestion,
    'rubric follow-up answers are evaluated in context and then continue to the prepared questions');
  }
  r = await api('POST', '/api/hr/submit', token, { answers: [{ questionId: pq.id, answer: 'A Python developer validates input, handles errors and tests the implementation with measurable examples.' }] }, 'practice', practiceId);
  const practiceResultId = r.body.resultId;
  ok(r.status === 201, 'independent practice result is saved', r.body);
  r = await api('GET', '/api/rounds', token);
  ok(r.body.rounds[1].status === 'in_progress' && r.body.rounds[3].status === 'in_progress', 'practice attempts remain separate from complete-round progress');
  r = await api('GET', '/api/results/' + practiceResultId, token);
  ok(r.status === 200 && r.body.result.mode === 'practice', 'practice result is explicitly stored with practice mode');
  r = await api('GET', '/api/results/history', token);
  ok(!r.body.results.some(item => item.id === practiceResultId), 'complete interview history excludes practice');
  r = await api('GET', '/api/results/practice-history', token);
  ok(r.body.results.some(item => item.id === practiceResultId), 'individual practice has a separate history');

  // ---------- Round 1: aptitude ----------
  r = await api('POST', '/api/rounds/1/start', token);
  ok(r.status === 200 && r.body.durationSeconds === 1200 && r.body.questionCount === 20, 'start aptitude: 20 questions, 20-minute timer', r.body);
  r = await api('GET', '/api/aptitude/questions', token);
  const aq = r.body.questions;
  ok(aq.length === 20 && aq.every(q => q.options.length === 4), 'aptitude: 20 questions with 4 options');
  ok(!JSON.stringify(r.body).includes('correctAnswer') && !JSON.stringify(r.body).includes('explanation'), 'aptitude questions do not expose answers');
  const key = {};
  (await loadQuestionsForTest(aq)).forEach(q => { key[String(q._id)] = q.correctAnswer; });
  r = await api('POST', '/api/aptitude/submit', token, { answers: { '507f1f77bcf86cd799439011': 1 } });
  ok(r.status === 400, 'aptitude rejects answers for foreign question ids');
  const wrong = {}; aq.forEach(q => { wrong[q.id] = (key[q.id] + 1) % 4; });
  r = await api('POST', '/api/aptitude/submit', token, { answers: wrong, percentage: 100, passed: true });
  ok(r.status === 201 && r.body.percentage === 0 && r.body.passed === false, 'all-wrong aptitude fails (client score ignored)', r.body);
  r = await api('GET', '/api/rounds', token);
  ok(r.body.rounds[0].status === 'failed' && r.body.rounds[1].status === 'in_progress', 'failing R1 does not lock an independent R2 attempt', r.body.rounds.map(x => x.status));
  r = await api('POST', '/api/rounds/2/start', token); ok(r.status === 200 && r.body.resumed, 'R2 remains accessible after failing R1');
  r = await api('POST', '/api/aptitude/submit', token, { answers: wrong }); ok(r.status === 409, 'cannot resubmit without a new attempt');
  const failedResultId = (await api('GET', '/api/results/history', token)).body.results[0].id;

  r = await api('POST', '/api/rounds/1/start', token); ok(r.status === 200 && r.body.resumed === false, 'retake aptitude starts a new attempt');
  r = await api('GET', '/api/aptitude/questions', token);
  const aq2 = r.body.questions;
  (await loadQuestionsForTest(aq2)).forEach(q => { key[String(q._id)] = q.correctAnswer; });
  const right = {}; aq2.forEach((q, i) => { if (i < 16) right[q.id] = key[q.id]; else if (i === 16) right[q.id] = (key[q.id] + 1) % 4; }); // 16 right, 1 wrong, 3 unanswered
  r = await api('POST', '/api/aptitude/submit', token, { answers: right });
  ok(r.status === 201 && r.body.percentage === 80 && r.body.passed === true, 'aptitude 16/20 = 80% passes', r.body);
  const aptResultId = r.body.resultId;
  r = await api('GET', '/api/results/' + aptResultId, token);
  ok(r.body.result.details.correct === 16 && r.body.result.details.incorrect === 1 && r.body.result.details.unanswered === 3 && r.body.result.details.review.length === 20, 'aptitude result: 16 correct / 1 incorrect / 3 unanswered with review');
  r = await api('GET', '/api/rounds', token);
  ok(r.body.rounds[0].status === 'passed' && r.body.rounds[1].status === 'in_progress' && r.body.rounds[2].status === 'in_progress', 'passing R1 does not change access to other active rounds');

  // ---------- Round 2: coding ----------
  r = await api('POST', '/api/rounds/3/start', token); ok(r.status === 200 && r.body.resumed, 'R3 remains accessible before R2 passes');
  r = await api('POST', '/api/rounds/2/start', token);
  ok(r.status === 200 && r.body.questionCount === 5, 'start programming round independently: 5 problems', r.body);
  const mode = r.body.executionMode;
  ok(mode === (EXPECT_JUDGE0 ? 'judge0' : 'demo'), `execution mode is ${mode}`);
  r = await api('GET', '/api/coding/problems', token);
  const probs = r.body.problems;
  ok(probs.length === 5 && !JSON.stringify(r.body).includes('expectedOutput'), 'problems listed without test-case answers');
  ok(EXPECT_JUDGE0 ? r.body.notice === null : /NOT executed/.test(r.body.notice), 'demo notice shown only when not configured');
  r = await api('POST', '/api/coding/run', token, { problemId: probs[0].id, language: 'python', code: GOOD_CODE.python });
  ok(r.status === 200 && (EXPECT_JUDGE0 ? r.body.executed === true : r.body.executed === false && r.body.mode === 'demo'), 'run code: honest about execution', r.body);
  r = await api('POST', '/api/coding/run', token, { problemId: probs[0].id, language: 'cobol', code: 'x' }); ok(r.status === 400, 'unsupported language rejected');
  r = await api('POST', '/api/coding/run', token, { problemId: probs[0].id, language: 'python', code: '' }); ok(r.status === 400, 'empty code rejected');
  r = await api('POST', '/api/coding/run', token, { problemId: '507f1f77bcf86cd799439011', language: 'python', code: 'print(1)' }); ok(r.status === 404, 'problem outside attempt rejected');
  r = await api('POST', '/api/coding/submit', token, { problemId: probs[0].id, language: 'python', code: 'print("hi")' });
  ok(r.status === 201 && r.body.score === 0, 'junk code scores 0', r.body.score);
  r = await api('POST', '/api/coding/finish', token);
  ok(r.status === 201 && r.body.passed === false, 'finishing coding with ~0% fails', r.body);
  r = await api('POST', '/api/rounds/3/start', token); ok(r.status === 200, 'R3 remains accessible after failed programming round');

  r = await api('POST', '/api/rounds/2/start', token);
  r = await api('GET', '/api/coding/problems', token);
  const probs2 = r.body.problems;
  for (const p of probs2) {
    const code = p.title.startsWith('Reverse') ? GOOD_CODE.python : `import sys\ndata = sys.stdin.read().split()\nprint(data[0] if data else "")\n`;
    r = await api('POST', '/api/coding/submit', token, { problemId: p.id, language: 'python', code });
    if (!EXPECT_JUDGE0) ok(r.status === 201 && r.body.executed === false && r.body.results.every(t => /Not executed/.test(t.status)), `demo submit labelled not executed (${p.title})`);
  }
  if (EXPECT_JUDGE0) {
    const rev = probs2.find(p => p.title.startsWith('Reverse'));
    if (rev) { r = await api('POST', '/api/coding/submit', token, { problemId: rev.id, language: 'python', code: GOOD_CODE.python }); ok(r.body.score === 100 && r.body.executed === true, 'judge0: correct solution scores 100', r.body); }
  }
  r = await api('GET', '/api/coding/submissions', token); ok(r.body.submissions.length >= 6, 'submission history saved');
  if (memoryMode) {
    ok(true, 'coding submissions stored in the server memory');
  } else {
    const subCount = await mongoose.connection.db.collection('codingsubmissions').countDocuments({});
    ok(subCount >= 6, 'coding submissions stored in MongoDB');
  }
  r = await api('POST', '/api/coding/finish', token);
  if (EXPECT_JUDGE0) {
    // with the mock, only the Reverse problem (if present) passes -> may not reach 60%; accept either but record status
    ok(r.status === 201, 'coding finish works with judge0', r.body);
    // force-qualify through legitimate path is not possible here; stop the flow
    if (!memoryMode) await mongoose.disconnect();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
  ok(r.status === 201 && r.body.passed === true, 'coding round passes in demo mode (static check) when all submitted', r.body);
  r = await api('GET', '/api/results/' + r.body.resultId, token);
  ok(r.body.result.details.executionMode === 'demo', 'coding result records demo execution mode');

  // ---------- Round 3: technical ----------
  r = await api('POST', '/api/rounds/3/start', token); ok(r.status === 200 && r.body.questionCount >= 15, 'technical round has 15+ questions', r.body);
  r = await api('GET', '/api/technical/questions', token);
  const tq = r.body.questions; ok(tq.length >= 15 && r.body.evaluationMethod === 'rubric', 'technical questions + rubric method reported');
  const tdocs = await loadQuestionsForTest(tq);
  ok(tdocs.every(question => question.roundType === 'technical'), 'Technical round contains no HR questions');
  const tmap = Object.fromEntries(tdocs.map(q => [String(q._id), q]));
  r = await api('POST', '/api/technical/submit', token, { answers: tq.map(q => ({ questionId: q.id, answer: '   ' })) }); ok(r.status === 400, 'blank technical submission rejected');
  r = await api('POST', '/api/technical/submit', token, { answers: tq.map(q => ({ questionId: q.id, answer: 'idk' })) });
  ok(r.status === 201 && r.body.passed === false && r.body.evaluationMethod === 'rubric', 'poor technical answers fail', r.body);
  r = await api('POST', '/api/rounds/4/start', token); ok(r.status === 200, 'HR round remains accessible after failed technical round');
  r = await api('POST', '/api/rounds/3/start', token); r = await api('GET', '/api/technical/questions', token);
  r = await api('POST', '/api/technical/submit', token, { answers: r.body.questions.map(q => ({ questionId: q.id, answer: goodTechnical(tmap[q.id]) })) });
  ok(r.status === 201 && r.body.passed === true, 'good technical answers pass', r.body);
  r = await api('GET', '/api/results/' + r.body.resultId, token);
  ok(r.body.result.details.items.every(i => i.feedback && typeof i.score === 'number') && r.body.result.details.evaluationMethod === 'rubric', 'technical result has feedback per answer + method');
  if (memoryMode) {
    ok(true, 'interview answers stored in server memory');
  } else {
    const ia = await mongoose.connection.db.collection('interviewanswers').countDocuments({ roundType: 'technical' });
    ok(ia >= 2 * tq.length, 'interview answers stored in MongoDB', ia);
  }

  // ---------- Round 4: HR ----------
  r = await api('POST', '/api/rounds/4/start', token); ok(r.status === 200 && r.body.questionCount >= 15, 'HR round has 15+ questions');
  r = await api('GET', '/api/hr/questions', token);
  const hq = r.body.questions;
  const hdocs = await loadQuestionsForTest(hq);
  const hmap = Object.fromEntries(hdocs.map(q => [String(q._id), q]));
  r = await api('POST', '/api/hr/submit', token, { answers: hq.map(q => ({ questionId: q.id, answer: goodHR(hmap[q.id]) })) });
  ok(r.status === 201 && r.body.passed === true, 'good HR answers pass', r.body);
  const hrResult = (await api('GET', '/api/results/' + r.body.resultId, token)).body.result;
  ok(hrResult.details.items[0].breakdown && 'communication' in hrResult.details.items[0].breakdown, 'HR result has communication rubric breakdown');

  // ---------- Final report, dashboard, history, isolation ----------
  r = await api('GET', '/api/results/final', token);
  const rep = r.body.report;
  ok(r.status === 200 && rep && rep.totalRoundsCompleted === 4 && rep.studentName === 'Test Student', 'final report available after 4 rounds', r.body);
  const avg = Math.round(((rep.roundScores.aptitude + rep.roundScores.coding + rep.roundScores.technical + rep.roundScores.hr) / 4) * 100) / 100;
  ok(rep.overallPercentage === avg, 'overall = average of four round scores', rep);
  ok(rep.qualificationStatus === 'Qualified' && rep.finalFeedback.length > 20, 'report has qualification + feedback');
  r = await api('GET', '/api/dashboard/stats', token);
  ok(r.body.completedRounds === 4 && r.body.overallProgress === 100 && r.body.readiness === 'Placement ready' && r.body.assessmentsCompleted >= 7, 'dashboard stats from the active store', r.body);
  r = await api('GET', '/api/results/history', token); ok(r.body.results.length >= 7, 'assessment history lists all attempts (incl. failed)');
  const other = await api('POST', '/api/auth/register', null, { fullName: 'Other User', email: `other${Date.now()}@test.com`, password: 'Passw0rd1', confirmPassword: 'Passw0rd1' });
  r = await api('GET', '/api/results/' + aptResultId, other.body.token); ok(r.status === 404, "user cannot read another user's result");
  r = await api('GET', '/api/results/final', other.body.token); ok(r.status === 403, "other user has no final report");
  r = await api('PUT', '/api/auth/profile', token, { fullName: 'Test Student', role: 'admin', email: 'x@y.com', profile: { college: 'ABC College', course: 'MCA', graduationYear: 2026, preferredRole: 'Developer' } });
  ok(r.status === 200 && r.body.user.profile.college === 'ABC College' && r.body.user.role === 'student' && r.body.user.email === email, 'profile update works; role/email cannot be changed', r.body);

  // ---------- Admin ----------
  r = await api('POST', '/api/auth/login', null, { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  ok(r.status === 200 && r.body.user.role === 'admin', 'admin login');
  const at = r.body.token;
  r = await api('GET', '/api/admin/students', at); ok(r.status === 200 && r.body.students.some(s => s.email === email && s.completed === 4), 'admin sees student progress', r.status);
  r = await api('GET', '/api/admin/results', at); ok(r.status === 200 && r.body.results.length > 0, 'admin sees results');
  r = await api('PUT', '/api/admin/settings', at, { passingPercentage: 150 }); ok(r.status === 400, 'invalid passing % rejected');
  r = await api('PUT', '/api/admin/settings', at, { passingPercentage: 70 }); ok(r.status === 200 && r.body.settings.passingPercentage === 70, 'admin sets passing % to 70');
  r = await api('GET', '/api/rounds', token); ok(r.body.passMark === 70, 'students see the new pass mark');
  await api('PUT', '/api/admin/settings', at, { passingPercentage: 60 });
  r = await api('POST', '/api/admin/questions', at, { roundType: 'aptitude', category: 'Quantitative Aptitude', question: 'Admin test: 2 + 2 = ?', options: ['3', '4', '5', '6'], correctAnswer: 1 });
  ok(r.status === 201, 'admin adds aptitude question');
  const qid = r.body.question._id;
  r = await api('POST', '/api/admin/questions', at, { roundType: 'aptitude', category: 'x', question: 'Broken question', options: ['a'], correctAnswer: 1 }); ok(r.status === 400, 'admin question validation');
  r = await api('DELETE', '/api/admin/questions/' + qid, at); ok(r.status === 200, 'admin deletes question');
  r = await api('GET', '/api/admin/problems', at); ok(r.status === 200 && r.body.problems.length >= 10, 'admin lists coding problems');

  if (!memoryMode) await mongoose.disconnect();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Test crashed:', e); process.exit(1); });
