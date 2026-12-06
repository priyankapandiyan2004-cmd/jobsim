// Evaluates written interview answers.
//  - Default: transparent RUBRIC evaluation (keyword coverage, completeness, communication). No AI involved.
//  - Optional: AI evaluation through the Anthropic API when AI_API_KEY is set. Falls back to the rubric on any failure.
// Every result carries `evaluationMethod` ('rubric' or 'ai') so the UI can show which one was used.

const words = t => (t.toLowerCase().match(/[a-z0-9+#.']+/g) || []);
const sentences = t => t.split(/[.!?]+/).map(s => s.trim()).filter(Boolean);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function keywordHits(answer, keywords) {
  const text = answer.toLowerCase();
  const hit = [], missed = [];
  (keywords || []).forEach(k => (text.includes(k.toLowerCase()) ? hit : missed).push(k));
  return { hit, missed };
}

// ---------- Technical rubric: 70% concept coverage + 30% completeness ----------
function rubricTechnical(q, answer) {
  const text = (answer || '').trim();
  const wc = words(text).length;
  if (!wc) return { score: 0, feedback: 'No answer was given. Write at least 2-3 sentences that explain the concept.', missingConcepts: q.keywords.slice(0, 4), breakdown: { coverage: 0, completeness: 0 } };
  const { hit, missed } = keywordHits(text, q.keywords);
  const needed = Math.max(2, Math.ceil(q.keywords.length * 0.5));
  const coverage = clamp(hit.length / needed, 0, 1);
  const completeness = clamp(wc / 40, 0, 1); // 40+ words = complete
  const score = Math.round(70 * coverage + 30 * completeness);
  const parts = [];
  parts.push(hit.length ? `Good: you mentioned ${hit.slice(0, 5).join(', ')}.` : 'Your answer did not mention the key concepts expected for this question.');
  if (missed.length && coverage < 1) parts.push(`Consider adding: ${missed.slice(0, 4).join(', ')}.`);
  if (completeness < 1) parts.push(`Your answer is short (${wc} words). Aim for 40+ words with an example.`);
  return { score, feedback: parts.join(' '), missingConcepts: coverage < 1 ? missed.slice(0, 5) : [], breakdown: { coverage: Math.round(coverage * 100), completeness: Math.round(completeness * 100) } };
}

// ---------- HR rubric: relevance 30 + completeness 30 + communication 25 + examples 15 ----------
function rubricHR(q, answer) {
  const text = (answer || '').trim();
  const w = words(text);
  const wc = w.length;
  if (!wc) return { score: 0, feedback: 'No answer was given. Aim for 4-6 sentences with a clear structure.', missingConcepts: [], breakdown: { relevance: 0, completeness: 0, communication: 0, examples: 0 } };

  const { hit } = keywordHits(text, q.keywords);
  const relevance = clamp(hit.length / Math.max(1, Math.min(3, q.keywords.length)), 0, 1);

  // completeness: ideal 50-150 words
  let completeness = wc < 50 ? wc / 50 : wc > 220 ? 0.7 : 1;
  completeness = clamp(completeness, 0, 1);

  // communication: several sentences, sensible sentence length, proper capitalisation, little repetition
  const sents = sentences(text);
  const avgLen = wc / Math.max(1, sents.length);
  let comm = 0;
  comm += clamp(sents.length / 4, 0, 1) * 0.4;
  comm += (avgLen >= 8 && avgLen <= 28 ? 1 : 0.5) * 0.3;
  comm += (/^[A-Z]/.test(text) ? 1 : 0.4) * 0.15;
  const unique = new Set(w).size / wc;
  comm += clamp((unique - 0.4) / 0.3, 0, 1) * 0.15;

  const exampleMarkers = /(for example|for instance|e\.g\.|such as|in my (project|internship|college)|i (built|developed|led|created|learned|completed)|\b\d+\b)/i;
  const examples = exampleMarkers.test(text) ? 1 : 0;

  const score = Math.round(30 * relevance + 30 * completeness + 25 * comm + 15 * examples);
  const tips = [];
  if (relevance < 0.6) tips.push(`Stay closer to the question (try touching on: ${q.keywords.slice(0, 3).join(', ')}).`);
  if (completeness < 1) tips.push(wc < 50 ? `Your answer is short (${wc} words); aim for 50-150 words.` : 'Your answer is quite long; make it more concise.');
  if (comm < 0.7) tips.push('Use 4-6 clear sentences, start with a capital letter and avoid repeating words.');
  if (!examples) tips.push('Back your points with a specific example from your project, internship or college life.');
  return {
    score,
    feedback: tips.length ? tips.join(' ') : 'Well structured, relevant and supported with an example. Keep this style.',
    missingConcepts: relevance < 0.6 ? q.keywords.slice(0, 3) : [],
    breakdown: { relevance: Math.round(relevance * 100), completeness: Math.round(completeness * 100), communication: Math.round(comm * 100), examples: examples * 100 }
  };
}

async function aiEvaluate(roundType, items) {
  const prompt = `You are a strict but fair ${roundType === 'hr' ? 'HR' : 'technical'} interviewer for a fresher placement test.
Score each answer from 0 to 100 and give 1-2 sentences of feedback plus up to 3 missing concepts.
Return ONLY a JSON array with one object per item, in order: [{"score":number,"feedback":string,"missingConcepts":[string]}]
Items:\n${JSON.stringify(items.map((it, i) => ({ i, question: it.question, answer: it.answer })))}`;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.AI_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: process.env.AI_MODEL || 'claude-sonnet-4-6', max_tokens: 3000, messages: [{ role: 'user', content: prompt }] }),
    signal: AbortSignal.timeout(45000)
  });
  if (!res.ok) throw new Error(`AI API responded ${res.status}`);
  const data = await res.json();
  const text = (data.content || []).map(c => c.text || '').join('').replace(/```json|```/g, '').trim();
  const arr = JSON.parse(text);
  if (!Array.isArray(arr) || arr.length !== items.length) throw new Error('AI returned unexpected shape');
  return arr.map(a => ({
    score: clamp(Math.round(Number(a.score) || 0), 0, 100),
    feedback: String(a.feedback || '').slice(0, 600),
    missingConcepts: Array.isArray(a.missingConcepts) ? a.missingConcepts.slice(0, 5).map(String) : []
  }));
}

// questions: Question docs; answers: map questionId -> text
async function evaluateAnswers(roundType, questions, answerMap) {
  const rubric = roundType === 'hr' ? rubricHR : rubricTechnical;
  const items = questions.map(q => ({ q, question: q.question, answer: (answerMap[String(q._id)] || '').trim() }));
  let method = 'rubric';
  let evals = items.map(it => rubric(it.q, it.answer));
  let aiNote = process.env.AI_API_KEY ? '' : 'AI evaluation not configured; rubric used.';
  if (process.env.AI_API_KEY) {
    try {
      const nonEmpty = items.filter(it => it.answer);
      if (nonEmpty.length) {
        const ai = await aiEvaluate(roundType, nonEmpty);
        let k = 0;
        evals = items.map((it, i) => (it.answer ? { ...ai[k++], breakdown: null } : evals[i]));
        method = 'ai';
      }
    } catch (e) {
      console.error('AI evaluation failed, using rubric:', e.message);
      aiNote = 'AI evaluation failed; rubric used instead.';
    }
  }
  return { method, aiNote, evals: items.map((it, i) => ({ questionId: it.q._id, question: it.question, category: it.q.category, answer: it.answer, ...evals[i] })) };
}

module.exports = { evaluateAnswers };
