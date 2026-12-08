(function () {
  const params = new URLSearchParams(location.search);
  const isFinal = params.get('final') === '1';
  const { api, esc, initShell, icons, fmtDate, fmtDay, statusBadge, emptyState, toast, setLoading } = JobSim;
  if (!initShell(isFinal ? 'final' : 'history')) return;
  const view = document.getElementById('view');
  const PAGES = { 1: 'aptitude.html', 2: 'coding.html', 3: 'technical.html', 4: 'hr.html' };
  const NAMES = { 1: 'Aptitude', 2: 'Programming', 3: 'Technical interview', 4: 'Maya HR interview' };

  const ring = (pct, ok) => `<div class="ring" style="--p:${pct};--target-p:${pct};--c:${ok ? 'var(--ok)' : 'var(--bad)'}" role="img" aria-label="${pct} percent"><div>${pct}%</div></div>`;
  const bar = (pct, cls) => `<div class="progress ${cls || ''}"><span style="width:${pct}%"></span></div>`;

  function actions(r) {
    const n = r.roundNumber;
    return `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:20px" class="no-print">
      <a class="btn ${r.passed ? 'btn-outline' : 'btn-primary'}" href="${PAGES[n]}"><i data-lucide="rotate-ccw"></i>Retake round</a>
      <a class="btn btn-outline" href="dashboard.html"><i data-lucide="layout-dashboard"></i>Back to dashboard</a>
      <a class="btn btn-outline" href="history.html"><i data-lucide="history"></i>View assessment history</a></div>`;
  }

  function header(r, kvHtml, extra) {
    const d = r.details || {};
    return `<div class="page-head"><div><h1>${esc(r.roundName)} result</h1><p>Completed ${fmtDate(r.completedAt)}</p></div>${statusBadge(r.passed ? 'passed' : 'failed')}</div>
      <section class="card"><div class="result-hero">${ring(r.percentage, r.passed)}<div style="flex:1;min-width:240px">
        <h2 style="margin-bottom:4px">${r.passed ? 'Round passed' : 'Keep practising'}</h2>
        <p class="muted">${r.passed ? `You scored ${r.percentage}%, above the ${r.passMark}% pass mark. You can retake this round or choose another at any time.` : `You scored ${r.percentage}%. The pass mark is ${r.passMark}%. Review the feedback below, then retake this round whenever you like. Other rounds remain available.`}</p>
        <span class="badge purple">Performance: ${esc(d.performance || '')}</span></div><div class="kv">${kvHtml}</div></div><div id="result-voice"></div>${extra || ''}</section>`;
  }
  const kv = (b, s) => `<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`;

  function aptitude(r) {
    const d = r.details;
    const mins = Math.floor(d.timeTakenSeconds / 60), secs = d.timeTakenSeconds % 60;
    const cats = Object.entries(d.byCategory).map(([c, v]) => { const p = Math.round((v.correct / v.total) * 100); return `<div class="score-row"><span>${esc(c)}</span>${bar(p, p >= 60 ? 'ok' : 'bad')}<b>${p}%</b></div>`; }).join('');
    return header(r, kv(d.correct, 'Correct answers') + kv(d.incorrect, 'Incorrect answers') + kv(d.unanswered, 'Unanswered') + kv(d.total, 'Total questions') + kv(`${mins}m ${secs}s`, 'Time taken'))
      + `<section class="card"><h2>Section-wise performance</h2>${cats}</section>
      <section class="card"><h2>Answer review</h2>${d.review.map((q, i) => `<div class="review-item"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span class="tag">${esc(q.category)}</span>${statusBadge(q.isCorrect ? 'passed' : 'failed').replace(/>(Passed|Failed)</, q.isCorrect ? '>Correct<' : q.selected === null ? '>Unanswered<' : '>Incorrect<')}</div>
        <p class="q-text" style="font-size:1rem">${i + 1}. ${esc(q.question)}</p>
        ${q.options.map((o, k) => `<div class="option ${k === q.correctAnswer ? 'correct' : k === q.selected ? 'wrong' : ''}" style="cursor:default"><span class="key">${'ABCD'[k]}</span><span>${esc(o)}${k === q.correctAnswer ? ' <b>(correct answer)</b>' : ''}${k === q.selected && k !== q.correctAnswer ? ' <b>(your answer)</b>' : ''}${k === q.selected && k === q.correctAnswer ? ' <b>(your answer)</b>' : ''}</span></div>`).join('')}
        ${q.explanation ? `<div class="feedback-box"><strong>Explanation:</strong> ${esc(q.explanation)}</div>` : ''}</div>`).join('')}</section>` + actions(r);
  }

  function coding(r) {
    const d = r.details;
    return header(r, kv(d.solved, 'Fully solved') + kv(d.total, 'Problems in attempt') + kv(d.executionMode === 'demo' ? 'Demo' : 'Judge0', 'Evaluation mode'),
      d.executionMode === 'demo' ? '<div class="callout warn" style="margin-top:18px"><strong>Demo mode:</strong> Judge0 was not configured, so code was not executed. Scores come from a basic static check and are not real test results.</div>' : '')
      + `<section class="card"><h2>Score per problem</h2>${d.perProblem.map(p => `<div class="score-row"><span>${esc(p.title)}</span>${bar(p.bestScore, p.bestScore === 100 ? 'ok' : p.bestScore > 0 ? '' : 'bad')}<b>${p.bestScore}%</b></div>`).join('')}
      <p class="muted small" style="margin:8px 0 0">Round score is the average of your best score on each problem.</p></section>` + actions(r);
  }

  function interview(r) {
    const d = r.details, hr = r.roundNumber === 4;
    const method = d.evaluationMethod === 'ai' ? 'AI evaluation' : 'Rubric-based evaluation (no AI used)';
    return header(r, kv(d.answeredCount + '/' + d.total, 'Questions answered') + kv(method.split(' ')[0], 'Evaluation method'),
      `<div class="callout info" style="margin-top:18px"><strong>${esc(method)}.</strong> ${esc(d.evaluationNote || '')} ${hr ? 'Voice transcription is used as text; vocal tone and facial expressions are not scored.' : ''}</div>`)
      + `<section class="grid grid-2" style="margin-top:18px"><div class="card"><h2>Strengths</h2>${d.strengths.length ? `<ul class="list-clean">${d.strengths.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="muted">No category scored 70% or more yet. Keep practising.</p>'}</div>
        <div class="card"><h2>Areas to improve</h2>${d.improvements.length || d.missingConcepts.length ? `<ul class="list-clean">${d.improvements.map(s => `<li>${esc(s)}</li>`).join('')}</ul>${d.missingConcepts.length ? `<p class="small muted" style="margin:10px 0 4px">Concepts to revise:</p><div class="chips">${d.missingConcepts.map(c => `<span class="chip">${esc(c)}</span>`).join('')}</div>` : ''}` : '<p class="muted">Nothing below 60%. Nice work.</p>'}</div></section>
      <section class="card"><h2>Feedback per answer</h2>${d.items.map((it, i) => `<div class="review-item"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span class="tag">${esc(it.category)}</span><b>${it.score}/100</b></div>
        <p class="q-text" style="font-size:1rem">${i + 1}. ${esc(it.question)}</p>
        <p class="muted small" style="white-space:pre-wrap;margin-bottom:0"><strong>Your answer:</strong> ${it.answer ? esc(it.answer) : '<em>No answer given</em>'}</p>
        <div class="feedback-box">${esc(it.feedback)}</div>
        ${it.breakdown ? `<div class="chips">${Object.entries(it.breakdown).map(([k, v]) => `<span class="chip" style="background:var(--royal-soft);color:var(--royal)">${esc(k)} ${v}%</span>`).join('')}</div>` : ''}
        ${it.missingConcepts && it.missingConcepts.length ? `<div class="chips">${it.missingConcepts.map(c => `<span class="chip">Missing: ${esc(c)}</span>`).join('')}</div>` : ''}</div>`).join('')}</section>` + actions(r);
  }

  async function showRound(id) {
    try {
      const { result } = await api('GET', '/api/results/' + encodeURIComponent(id));
      if (window.JobSimCoaches) window.JobSimCoaches.setScore(result.percentage);
      view.innerHTML = { 1: aptitude, 2: coding, 3: interview, 4: interview }[result.roundNumber](result);
      icons();
      const readback = result.roundNumber === 1
        ? `${result.roundName}. Score ${result.percentage} percent. ${result.details.review.map((item, index) => `Question ${index + 1}: ${item.question}. ${item.isCorrect ? 'Correct.' : item.selected === null ? 'Unanswered.' : 'Incorrect.'} ${item.explanation || ''}`).join(' ')}`
        : result.roundNumber === 2
          ? `${result.roundName}. Score ${result.percentage} percent. ${result.details.perProblem.map(problem => `${problem.title}: ${problem.bestScore} percent.`).join(' ')} ${result.details.note || ''}`
          : `${result.roundName}. Score ${result.percentage} percent. ${result.details.strengths.join('. ')}. Areas to improve: ${result.details.improvements.join('. ')}. ${result.details.items.map((item, index) => `Question ${index + 1}: ${item.question}. Score ${item.score} out of 100. ${item.feedback}`).join(' ')}`;
      const reader = document.getElementById('result-voice');
      if (reader && window.JobSimVoice) JobSimVoice.create(reader, { getQuestion: () => readback }).speak(readback);
    } catch (e) { view.innerHTML = `<div class="card">${emptyState('file-x', 'Result not found', e.message, '<a class="btn btn-primary" href="history.html">Go to history</a>')}</div>`; icons(); }
  }

  // ---------- Final report ----------
  function makePdf(rep) {
    const lib = window.jspdf;
    if (!lib) { toast('PDF library did not load. Use Print and choose "Save as PDF" instead.', 'error'); return; }
    const doc = new lib.jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, M = 16; let y = 0;
    const need = h => { if (y + h > 280) { doc.addPage(); y = 20; } };
    const text = (t, size, bold, color, gap) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...(color || [11, 31, 75])); const lines = doc.splitTextToSize(String(t), W - 2 * M); need(lines.length * size * 0.45 + 2); doc.text(lines, M, y); y += lines.length * size * 0.45 + (gap === undefined ? 2 : gap); };
    doc.setFillColor(11, 31, 75); doc.rect(0, 0, W, 38, 'F');
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.text('JobSim Placement Performance Report', M, 20);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(185, 198, 236); doc.text('Practice simulation report generated from saved assessment data', M, 28);
    y = 50;
    text(rep.studentName, 16, true, null, 1); text(rep.email, 10, false, [93, 107, 138], 1); text('Completion date: ' + fmtDay(rep.completedAt), 10, false, [93, 107, 138], 8);
    text('Round scores', 13, true, null, 4);
    [['Aptitude', rep.roundScores.aptitude], ['Programming', rep.roundScores.coding], ['Technical interview', rep.roundScores.technical], ['Maya HR interview', rep.roundScores.hr]].forEach(([n, v]) => {
      need(10); doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(11, 31, 75); doc.text(n, M, y);
      doc.setFillColor(230, 234, 244); doc.rect(70, y - 4, 90, 4.5, 'F'); doc.setFillColor(36, 71, 214); doc.rect(70, y - 4, Math.max(0.5, 0.9 * v), 4.5, 'F');
      doc.setFont('helvetica', 'bold'); doc.text(v + '%', 165, y); y += 9;
    });
    y += 2;
    text(`Overall average: ${rep.overallPercentage}%  (${rep.performance})`, 13, true, null, 2);
    text(`Rounds completed: ${rep.totalRoundsCompleted} of 4     Qualification status: ${rep.qualificationStatus}`, 11, false, null, 8);
    text(`Readiness assessment: ${rep.readiness}`, 11, true, null, 3);
    if (rep.bestRound) text(`Best-performing round: ${rep.bestRound.name} (${rep.bestRound.score}%)`, 10.5, false, null, 4);
    if (rep.strongestTechnical) text(`Strongest technical subject: ${rep.strongestTechnical.name} (${rep.strongestTechnical.score}%)`, 10.5, false, null, 2);
    if (rep.weakestTechnical) text(`Technical subject to improve: ${rep.weakestTechnical.name} (${rep.weakestTechnical.score}%)`, 10.5, false, null, 6);
    text('Individual skill scores', 13, true, null, 3);
    (rep.skills || []).slice(0, 14).forEach(skill => {
      need(9); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(11, 31, 75); doc.text(skill.name, M, y);
      doc.setFillColor(230, 234, 244); doc.rect(70, y - 3.5, 90, 3.5, 'F');
      doc.setFillColor(36, 71, 214); doc.rect(70, y - 3.5, Math.max(0.5, 0.9 * skill.score), 3.5, 'F');
      doc.setFont('helvetica', 'bold'); doc.text(`${skill.score}%`, 165, y); y += 7;
    });
    text('Strengths', 13, true, null, 3);
    (rep.strengths.length ? rep.strengths : ['No standout strengths recorded; keep practising.']).forEach(s => text('- ' + s, 10.5, false, null, 1.5));
    y += 5; text('Areas for improvement', 13, true, null, 3);
    (rep.improvements.length ? rep.improvements : ['No major gaps found in the saved results.']).forEach(s => text('- ' + s, 10.5, false, null, 1.5));
    y += 5; text('Recommended job roles', 13, true, null, 3);
    (rep.roleRecommendations || []).forEach(role => text(`- ${role.role}: ${role.label} (${role.matchScore}%). ${role.reason}`, 10, false, null, 2));
    y += 5; text('Personalized learning roadmap', 13, true, null, 3);
    (rep.learningRoadmap || []).forEach(step => text('- ' + step, 10, false, null, 2));
    y += 5; text('Final feedback', 13, true, null, 3); text(rep.finalFeedback, 10.5, false, null, 6);
    text('This report reflects performance in a practice simulation only. It is not a certificate and not a placement guarantee.', 9, false, [93, 107, 138]);
    doc.save(`JobSim-Report-${rep.studentName.replace(/[^A-Za-z0-9]+/g, '-')}.pdf`);
  }

  async function showFinal() {
    try {
      const { report: rep } = await api('GET', '/api/results/final');
      if (window.JobSimCoaches) window.JobSimCoaches.setScore(rep.overallPercentage);
      const rows = [['Aptitude', rep.roundScores.aptitude], ['Programming', rep.roundScores.coding], ['Technical interview', rep.roundScores.technical], ['Maya HR interview', rep.roundScores.hr]];
      const readback = `Final interview report for ${rep.studentName}. Overall score ${rep.overallPercentage} percent. ${rep.readiness}. ${rep.finalFeedback} Strongest technical subject: ${rep.strongestTechnical ? `${rep.strongestTechnical.name} at ${rep.strongestTechnical.score} percent.` : 'Not available.'} Weakest technical subject: ${rep.weakestTechnical ? `${rep.weakestTechnical.name} at ${rep.weakestTechnical.score} percent.` : 'Not available.'} Recommended roles: ${rep.roleRecommendations.map(role => `${role.role}, ${role.label}, ${role.matchScore} percent. ${role.reason}`).join(' ')} Learning roadmap: ${rep.learningRoadmap.join(' ')}`;
      view.innerHTML = `<div class="report"><div class="report-head"><div><h1>Placement performance report</h1><p>${esc(rep.studentName)} &middot; ${esc(rep.email)}</p><p>Completed ${fmtDay(rep.completedAt)}</p></div>
          <div style="text-align:right"><div style="font-size:2.2rem;font-weight:800">${rep.overallPercentage}%</div><span class="badge passed">${esc(rep.qualificationStatus)}</span></div></div>
        <div class="card" style="border-radius:0 0 var(--radius) var(--radius)">
          <div id="report-voice"></div>
          <div class="kv" style="margin-bottom:20px">${kv(rep.totalRoundsCompleted + ' / 4', 'Rounds completed') + kv(rep.performance, 'Overall performance') + kv(rep.overallPercentage + '%', 'Overall average') + kv(rep.bestRound ? `${rep.bestRound.name} · ${rep.bestRound.score}%` : 'Not available', 'Best-performing round')}</div>
          <h2>Round scores</h2>${rows.map(([n, v]) => `<div class="score-row"><span>${n}</span>${bar(v, 'ok')}<b>${v}%</b></div>`).join('')}
          <div class="grid grid-2" style="margin-top:22px"><section><h2>Skill-wise performance</h2>${rep.strongestTechnical ? `<p class="muted small">Strongest technical subject: <strong>${esc(rep.strongestTechnical.name)} (${rep.strongestTechnical.score}%)</strong></p>` : ''}
              ${rep.weakestTechnical ? `<p class="muted small">Needs the most practice: <strong>${esc(rep.weakestTechnical.name)} (${rep.weakestTechnical.score}%)</strong></p>` : ''}
              <div class="chart-box"><canvas id="report-skill-chart" aria-label="Chart of individual skill scores" role="img"></canvas></div></section>
            <section><h2>Recommended job roles</h2><div class="role-match-list">${rep.roleRecommendations.map(match => `<article class="role-match"><div><strong>${esc(match.role)}</strong><span class="badge ${match.matchScore >= 75 ? 'passed' : 'purple'}">${esc(match.label)} · ${match.matchScore}%</span></div><p class="muted small">${esc(match.reason)}</p></article>`).join('')}</div></section></div>
          <section class="card" style="margin-top:18px"><h2>Personalized learning roadmap</h2><ol class="list-clean">${rep.learningRoadmap.map(step => `<li>${esc(step)}</li>`).join('')}</ol></section>
          <div class="grid grid-2" style="margin-top:22px"><div><h2>Strengths</h2>${rep.strengths.length ? `<ul class="list-clean">${rep.strengths.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="muted">None recorded yet.</p>'}</div>
            <div><h2>Areas for improvement</h2>${rep.improvements.length ? `<ul class="list-clean">${rep.improvements.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="muted">No major gaps in your saved results.</p>'}</div></div>
          <h2 style="margin-top:22px">Readiness assessment</h2><p>${esc(rep.readiness)}</p>
          <h2 style="margin-top:22px">Final feedback</h2><p>${esc(rep.finalFeedback)}</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px" class="no-print"><button class="btn btn-primary" id="pdf"><i data-lucide="download"></i>Download PDF</button><button class="btn btn-outline" id="print"><i data-lucide="printer"></i>Print report</button><a class="btn btn-outline" href="dashboard.html">Back to dashboard</a></div></div></div>`;
      icons();
      if (window.JobSimVoice) JobSimVoice.create(document.getElementById('report-voice'), { getQuestion: () => readback }).speak(readback);
      if (window.Chart && rep.skills.length) {
        new Chart(document.getElementById('report-skill-chart'), {
          type: 'bar',
          data: { labels: rep.skills.slice(0, 10).map(skill => skill.name), datasets: [{ label: 'Score (%)', data: rep.skills.slice(0, 10).map(skill => skill.score), backgroundColor: '#38a9c5', borderRadius: 8 }] },
          options: { indexAxis: 'y', maintainAspectRatio: false, scales: { x: { min: 0, max: 100, ticks: { callback: value => value + '%' } } }, plugins: { legend: { display: false } } }
        });
      }
      document.getElementById('pdf').addEventListener('click', () => makePdf(rep));
      document.getElementById('print').addEventListener('click', () => window.print());
    } catch (e) {
      const pending = e.data && e.data.pendingRounds;
      view.innerHTML = `<div class="card">${emptyState('lock', 'Final report not available yet', e.message, `<a class="btn btn-primary" href="${pending ? PAGES[pending[0]] : 'dashboard.html'}">${pending ? 'Continue with Round ' + pending[0] : 'Back to dashboard'}</a>`)}</div>`;
      icons();
    }
  }

  if (isFinal) showFinal();
  else if (params.get('id')) showRound(params.get('id'));
  else view.innerHTML = `<div class="card">${emptyState('file-search', 'No result selected', 'Open a result from your assessment history.', '<a class="btn btn-primary" href="history.html">Go to history</a>')}</div>`, icons();
})();
