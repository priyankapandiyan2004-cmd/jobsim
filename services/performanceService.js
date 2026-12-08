const S = require('./scoringService');

const ROUND_NAMES = {
  1: 'Aptitude', 2: 'Programming', 3: 'Technical Interview', 4: 'Maya HR Interview'
};
const ROUND_KEYS = { 1: 'aptitude', 2: 'coding', 3: 'technical', 4: 'hr' };

function roundResults(results) {
  const latest = {}, best = {};
  results.forEach(result => {
    const n = result.roundNumber;
    if (!n) return;
    if (!latest[n] || new Date(result.completedAt) > new Date(latest[n].completedAt)) latest[n] = result;
    if (!best[n] || result.percentage > best[n].percentage) best[n] = result;
  });
  return { latest, best };
}

function analyze(results, roundScores) {
  const { latest, best } = roundResults(results);
  const scores = new Map();
  const addSkill = (name, value, source) => {
    if (!Number.isFinite(Number(value))) return;
    const key = name.trim();
    if (!key) return;
    const current = scores.get(key) || { name: key, values: [], sources: [] };
    current.values.push(Math.max(0, Math.min(100, Number(value))));
    if (!current.sources.includes(source)) current.sources.push(source);
    scores.set(key, current);
  };

  const aptitude = best[1] && best[1].details;
  if (aptitude && aptitude.byCategory) {
    Object.entries(aptitude.byCategory).forEach(([name, value]) => {
      if (value.total) addSkill(name, value.correct / value.total * 100, 'Aptitude');
    });
  }
  const coding = best[2] && best[2].details;
  if (coding && Array.isArray(coding.perProblem) && coding.perProblem.length) {
    coding.perProblem.forEach(problem => addSkill(problem.title, problem.bestScore, 'Programming'));
    addSkill('Coding Logic', coding.perProblem.reduce((sum, problem) => sum + problem.bestScore, 0) / coding.perProblem.length, 'Programming');
  }

  [3, 4].forEach(roundNumber => {
    const result = best[roundNumber];
    const items = result && result.details && result.details.items;
    if (!Array.isArray(items)) return;
    items.forEach(item => {
      if (item.category) addSkill(item.category, item.score, roundNumber === 3 ? 'Technical Interview' : 'Maya HR Interview');
    });
    if (roundNumber === 4) {
      const communication = items.filter(item => item.breakdown && Number.isFinite(Number(item.breakdown.communication)));
      addSkill(
        'Communication',
        communication.length
          ? communication.reduce((sum, item) => sum + Number(item.breakdown.communication), 0) / communication.length
          : result.percentage,
        'Maya HR Interview'
      );
    }
  });

  const skills = [...scores.values()]
    .map(item => ({ name: item.name, score: S.round2(item.values.reduce((sum, value) => sum + value, 0) / item.values.length), sources: item.sources }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const technicalSkills = skills.filter(skill => skill.sources.some(source => ['Programming', 'Technical Interview', 'Maya HR Interview'].includes(source))
    && !['communication', 'teamwork', 'self introduction', 'motivation', 'career goals', 'strengths', 'weaknesses'].includes(skill.name.toLowerCase()));
  const strongest = skills[0] || null;
  const weakest = skills.length ? skills[skills.length - 1] : null;
  const strongestTechnical = technicalSkills[0] || null;
  const weakestTechnical = technicalSkills.length ? technicalSkills[technicalSkills.length - 1] : null;
  const availableRounds = [1, 2, 3, 4].filter(number => roundScores[ROUND_KEYS[number]] !== null && roundScores[ROUND_KEYS[number]] !== undefined);
  const completed = availableRounds.length;
  const overall = completed ? S.round2(availableRounds.reduce((sum, number) => sum + roundScores[ROUND_KEYS[number]], 0) / completed) : 0;
  const bestRound = availableRounds.length
    ? availableRounds.map(number => ({ number, score: roundScores[ROUND_KEYS[number]] })).sort((a, b) => b.score - a.score)[0]
    : null;
  const lookup = term => {
    const found = skills.filter(skill => skill.name.toLowerCase().includes(term.toLowerCase()));
    return found.length ? found.reduce((sum, skill) => sum + skill.score, 0) / found.length : null;
  };
  const allFourMean = [1, 2, 3, 4].reduce((sum, n) => sum + (roundScores[['', 'aptitude', 'coding', 'technical', 'hr'][n]] || 0), 0) / 4;
  const roles = [
    { name: 'Frontend Developer', terms: ['html', 'css', 'javascript', 'frontend'], fallback: ['technical', 'coding', 'aptitude', 'hr'] },
    { name: 'UI/UX Designer', terms: ['accessibility', 'usability', 'design', 'verbal'], fallback: ['hr', 'aptitude', 'technical', 'coding'] },
    { name: 'Python Developer', terms: ['python', 'coding logic', 'data structures'], fallback: ['coding', 'technical', 'aptitude', 'hr'] },
    { name: 'Java Developer', terms: ['java', 'coding logic', 'data structures'], fallback: ['coding', 'technical', 'aptitude', 'hr'] },
    { name: 'Data Analyst', terms: ['sql', 'dbms', 'data analysis', 'statistics', 'quantitative'], fallback: ['aptitude', 'coding', 'technical', 'hr'] },
    { name: 'Full Stack Developer', terms: ['javascript', 'sql', 'dbms', 'html', 'css'], fallback: ['technical', 'coding', 'hr', 'aptitude'] },
    { name: 'Software Developer', terms: ['problem solving', 'data structures', 'coding logic'], fallback: ['technical', 'coding', 'aptitude', 'hr'] }
  ];
  const roleRecommendations = roles.map(role => {
    const matched = role.terms.map(lookup).filter(value => value !== null);
    const roundBased = role.fallback.map(key => roundScores[key]).filter(value => value !== null && value !== undefined);
    const relevantScore = matched.length
      ? matched.reduce((sum, value) => sum + value, 0) / matched.length
      : roundBased.reduce((sum, value) => sum + value, 0) / Math.max(1, roundBased.length);
    const matchScore = S.round2(relevantScore * 0.55 + allFourMean * 0.45);
    const strongestMatch = role.terms.map(term => skills.find(skill => skill.name.toLowerCase().includes(term.toLowerCase()))).find(Boolean);
    const weakestMatch = role.terms.map(term => skills.find(skill => skill.name.toLowerCase().includes(term.toLowerCase()))).filter(Boolean).sort((a, b) => a.score - b.score)[0];
    const why = strongestMatch
      ? `Supported by ${strongestMatch.name} (${strongestMatch.score}%) and performance across all four rounds (overall ${allFourMean.toFixed(1)}%).`
      : `Based on ${role.fallback.map(key => `${ROUND_NAMES[Object.keys(ROUND_KEYS).find(number => ROUND_KEYS[number] === key)] || key} ${roundScores[key] || 0}%`).join(', ')}; role-specific skill evidence is limited.`;
    const reason = weakestMatch && weakestMatch.score < 60
      ? `${why} Strengthen ${weakestMatch.name} (${weakestMatch.score}%) for a closer match.`
      : why;
    return {
      role: role.name,
      matchScore,
      label: completed < 4 ? 'In progress' : matchScore >= 80 ? 'Strong Match' : matchScore >= 70 ? 'Good Match' : matchScore >= 55 ? 'Moderate Match' : 'Needs Improvement',
      reason
    };
  }).sort((a, b) => b.matchScore - a.matchScore);

  const learningRoadmap = [];
  skills.filter(skill => skill.score < 70).slice(0, 5).forEach(skill => {
    learningRoadmap.push(`Practise ${skill.name}: review one core concept, complete two small exercises, and explain your approach aloud. Current evidence: ${skill.score}%.`);
  });
  [1, 2, 3, 4].forEach(number => {
    const key = ['aptitude', 'coding', 'technical', 'hr'][number - 1];
    if (roundScores[key] !== undefined && roundScores[key] < 70) {
      learningRoadmap.push(`Repeat the ${ROUND_NAMES[number]} round and target the unanswered or lowest-scoring questions before retaking it.`);
    }
  });
  if (!learningRoadmap.length) learningRoadmap.push('Maintain your current performance with one timed aptitude set, one coding exercise and one spoken mock interview each week.');

  return {
    skills,
    strongestSkill: strongest,
    weakestSkill: weakest,
    strongestTechnical,
    weakestTechnical,
    bestRound: bestRound ? { name: ROUND_NAMES[bestRound.number], score: bestRound.score } : null,
    overallPercentage: overall,
    completedRounds: completed,
    readiness: completed < 4 ? 'More rounds needed for a reliable readiness assessment' : overall >= 80 ? 'High interview readiness' : overall >= 60 ? 'Developing interview readiness' : 'Build core skills before interviewing',
    roleRecommendations,
    learningRoadmap
  };
}

module.exports = { analyze };
