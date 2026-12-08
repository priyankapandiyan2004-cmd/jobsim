// Shared logic for Round 3 (technical interview) and Round 4 (HR interview)
const Question = require('../models/Question');
const InterviewAnswer = require('../models/InterviewAnswer');
const Result = require('../models/Result');
const { HttpError, asyncHandler } = require('../middleware/errorHandler');
const S = require('./scoringService');
const { evaluateAnswers, aiInterviewTurn, rubricInterviewTurn } = require('./evaluationService');
const speechToText = require('./speechToTextService');
const R = require('../controllers/roundController');
const { forRole } = require('../config/interviewRoles');

function roleQuestions(questions, roundType, role) {
  return roundType === 'role' && role
    ? questions.map((question, index) => forRole(role, question, index))
    : questions;
}

function attemptRole(progress) {
  return progress.activeRole || progress.role;
}

const questionTypes = roundType => roundType === 'mixed' ? ['hr', 'technical'] : [roundType === 'role' ? 'hr' : roundType];

function recentConversation(body) {
  if (!Array.isArray(body.conversationHistory)) return [];
  return body.conversationHistory.slice(-8).filter(turn => turn && typeof turn.question === 'string' && typeof turn.answer === 'string')
    .map(turn => ({ question: turn.question.trim().slice(0, 300), answer: turn.answer.trim().slice(0, 1000) }))
    .filter(turn => turn.question && turn.answer);
}

async function createInterviewerResponse({ question, answer, evaluation, role, askedQuestions, conversationHistory, allowFollowUp, allowAI }) {
  const rubricTurn = rubricInterviewTurn({ question, answer, evaluation, allowFollowUp });
  if (!process.env.AI_API_KEY || !allowAI) {
    return {
      conversation: rubricTurn,
      conversationSource: 'rubric',
      conversationNote: process.env.AI_API_KEY
        ? 'Maya used the transparent rubric for this response because the optional AI service is temporarily unavailable.'
        : 'Maya used the transparent rubric for this response; the optional AI service is not configured.'
    };
  }
  try {
    const conversation = await aiInterviewTurn({
      question,
      answer,
      feedback: evaluation.feedback,
      scoreOutOf10: evaluation.scoreOutOf10,
      strengths: evaluation.strengths || [],
      improvementSuggestions: evaluation.improvementSuggestions || [],
      role,
      askedQuestions,
      conversationHistory,
      allowFollowUp,
      recommendedFollowUp: rubricTurn.followUpQuestion
    });
    return {
      conversation: { ...conversation, source: 'ai', scoreOutOf10: evaluation.scoreOutOf10 },
      conversationSource: 'ai',
      conversationNote: null
    };
  } catch (error) {
    console.error('AI interviewer turn failed; using rubric feedback:', error.message);
    return {
      conversation: rubricTurn,
      conversationSource: 'rubric',
      conversationNote: 'Maya used the transparent rubric for this response because the optional AI service is temporarily unavailable.'
    };
  }
}

module.exports = function interviewController(roundType, roundNumber) {
  const getQuestions = asyncHandler(async (req, res) => {
    const { progress } = await R.requireActiveAttempt(req.user._id, roundNumber, req);
    const docs = await Question.find({ _id: { $in: progress.activeQuestionIds }, roundType: { $in: questionTypes(roundType) } }).sort({ _id: 1 }).select('category question keywords roundType');
    const ordered = progress.activeQuestionIds.map(id => docs.find(q => String(q._id) === String(id))).filter(Boolean);
    const role = attemptRole(progress);
    const questions = roleQuestions(ordered, roundType, role);
    res.json({
      evaluationMethod: process.env.AI_API_KEY ? 'ai (falls back to rubric if the AI service fails)' : 'rubric',
      role: role || null,
      savedAnswers: progress.savedAnswers || {},
      questions: questions.map(q => ({ id: q._id, category: q.category, question: q.question }))
    });
  });

  const evaluate = asyncHandler(async (req, res) => {
    const { progress } = await R.requireActiveAttempt(req.user._id, roundNumber, req);
    const body = req.body || {};
    const { questionId, answer } = body;
    if (!progress.activeQuestionIds.map(String).includes(String(questionId))) {
      throw new HttpError(400, 'Question is not part of this active attempt.');
    }
    if (typeof answer !== 'string' || answer.length > 4000) {
      throw new HttpError(400, 'Answer must be text no longer than 4000 characters.');
    }
    if (!answer.trim()) throw new HttpError(400, 'Give an answer before requesting evaluation.');
    const docs = await Question.find({ _id: { $in: progress.activeQuestionIds }, roundType: { $in: questionTypes(roundType) } }).sort({ _id: 1 });
    const ordered = progress.activeQuestionIds.map(id => docs.find(q => String(q._id) === String(id))).filter(Boolean);
    const role = attemptRole(progress);
    const question = roleQuestions(ordered, roundType, role).find(q => String(q._id) === String(questionId));
    const conversationHistory = recentConversation(body);
    if (roundType === 'role' && body.virtualInterview === true && body.conversationOnly === true) {
      const askedQuestions = Array.isArray(body.askedQuestions)
        ? body.askedQuestions.filter(item => typeof item === 'string').slice(0, 30).map(item => item.slice(0, 500))
        : [];
      const prompt = typeof body.prompt === 'string' && body.prompt.trim()
        ? body.prompt.trim().slice(0, 400)
        : question.question;
      const result = await evaluateAnswers(roundType, [question], { [String(questionId)]: answer }, { role });
      const evaluation = result.evals[0];
      const interviewer = await createInterviewerResponse({
        question: prompt, answer, evaluation, role, askedQuestions, conversationHistory,
        allowFollowUp: false, allowAI: result.method === 'ai'
      });
      return res.json({ ...interviewer, evaluationMethod: result.method, evaluation });
    }
    const result = await evaluateAnswers(roundType, [question], { [String(questionId)]: answer }, { role });
    let interviewer = { conversation: null, conversationSource: null, conversationNote: null };
    if (roundType === 'role' && body.virtualInterview === true) {
      const askedQuestions = Array.isArray(body.askedQuestions)
        ? body.askedQuestions.filter(item => typeof item === 'string').slice(0, 30).map(item => item.slice(0, 500))
        : [];
      interviewer = await createInterviewerResponse({
        question: question.question,
        answer,
        evaluation: result.evals[0],
        role,
        askedQuestions,
        conversationHistory,
        allowFollowUp: body.allowFollowUp !== false,
        allowAI: result.method === 'ai'
      });
    }
    res.json({
      evaluationMethod: result.method,
      evaluationNote: result.aiNote,
      evaluation: result.evals[0],
      ...interviewer
    });
  });

  const submit = asyncHandler(async (req, res) => {
    const { progress, mode } = await R.requireActiveAttempt(req.user._id, roundNumber, req);
    const answers = req.body && req.body.answers;
    if (!Array.isArray(answers)) throw new HttpError(400, 'answers must be an array of { questionId, answer }');
    const allowed = new Set(progress.activeQuestionIds.map(String));
    const map = {};
    for (const a of answers) {
      if (!a || !allowed.has(String(a.questionId))) throw new HttpError(400, 'Answer supplied for a question that is not part of this attempt');
      if (typeof a.answer !== 'string') throw new HttpError(400, 'Each answer must be text');
      if (a.answer.length > 4000) throw new HttpError(400, 'An answer is too long (max 4000 characters)');
      map[String(a.questionId)] = a.answer;
    }
    if (!Object.values(map).some(v => v.trim())) throw new HttpError(400, 'Write at least one answer before submitting');

    const docs = await Question.find({ _id: { $in: progress.activeQuestionIds }, roundType: { $in: questionTypes(roundType) } }).sort({ _id: 1 });
    const ordered = progress.activeQuestionIds.map(id => docs.find(q => String(q._id) === String(id))).filter(Boolean);
    const role = attemptRole(progress);
    const questions = roleQuestions(ordered, roundType, role);
    const { method, aiNote, evals } = await evaluateAnswers(roundType, questions, map, { role });
    const percentage = S.round2(evals.reduce((s, e) => s + e.score, 0) / evals.length);

    // category summary -> strengths / improvements
    const cat = {};
    evals.forEach(e => { (cat[e.category] = cat[e.category] || []).push(e.score); });
    const catAvg = Object.entries(cat).map(([name, arr]) => ({ name, avg: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) }));
    const strengths = catAvg.filter(c => c.avg >= 70).map(c => `${c.name} (${c.avg}%)`);
    const improvements = catAvg.filter(c => c.avg < 60).map(c => `${c.name} (${c.avg}%)`);
    const missing = [...new Set(evals.flatMap(e => e.missingConcepts || []))].slice(0, 8);

    const outcome = await R.recordRoundResult(req.user._id, roundNumber, percentage, req);
    const resultDoc = await Result.create({
      userId: req.user._id, kind: 'round', mode, roundNumber, roundName: S.ROUNDS[roundNumber].title,
      percentage: outcome.percentage, passed: outcome.passed, passMark: outcome.passMark,
      details: {
        evaluationMethod: method, evaluationNote: aiNote,
        performance: S.performanceLabel(percentage), strengths, improvements, missingConcepts: missing,
        answeredCount: evals.filter(e => e.answer).length, total: evals.length,
        role,
        items: evals.map(e => ({ questionId: e.questionId, category: e.category, question: e.question, answer: e.answer, score: e.score, feedback: e.feedback, missingConcepts: e.missingConcepts, breakdown: e.breakdown }))
      }
    });
    await R.completePracticeAttempt(req, progress, resultDoc._id, outcome);
    await InterviewAnswer.insertMany(evals.map(e => ({
      userId: req.user._id, resultId: resultDoc._id, roundType: e.roundType, mode, questionId: e.questionId, question: e.question,
      answer: e.answer, feedback: e.feedback, missingConcepts: e.missingConcepts, score: e.score, evaluationMethod: method
    })));
    res.status(201).json({ resultId: resultDoc._id, percentage: outcome.percentage, passed: outcome.passed, passMark: outcome.passMark, evaluationMethod: method });
  });

  const capabilities = asyncHandler(async (req, res) => {
    res.json({
      aiConfigured: Boolean(process.env.AI_API_KEY),
      adaptiveFollowUps: Boolean(process.env.AI_API_KEY),
      speechToTextConfigured: roundType === 'role' && Boolean(process.env.OPENAI_API_KEY)
    });
  });

  const transcribe = asyncHandler(async (req, res) => {
    if (roundType !== 'role') throw new HttpError(404, 'Speech transcription is available for the HR interview only.');
    await R.requireActiveAttempt(req.user._id, roundNumber, req);
    const text = await speechToText.transcribe(req.body, req.get('content-type'));
    res.json({ text });
  });

  return { getQuestions, evaluate, submit, capabilities, transcribe };
};
