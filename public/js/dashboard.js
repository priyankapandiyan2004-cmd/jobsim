(function () {
  const { api, esc, initShell, icons, fmtDate, statusBadge, emptyState, toast } = JobSim;
  const user = initShell('dashboard');
  if (!user) return;
  JobSim.setInterviewMode('complete');
  const root = document.getElementById('dash');
  const ICONS = { 1: 'brain', 2: 'code-2', 3: 'messages-square', 4: 'users' };

  function animateStats() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.querySelectorAll('.stat .val').forEach(value => {
      const match = value.textContent.trim().match(/^(\d+(?:\.\d+)?)(.*)$/);
      if (!match) return;
      const target = Number(match[1]), suffix = match[2];
      const precision = (match[1].split('.')[1] || '').length;
      const start = performance.now();
      const tick = now => {
        const progress = Math.min(1, (now - start) / 650);
        const eased = 1 - Math.pow(1 - progress, 3);
        value.textContent = `${(target * eased).toFixed(precision)}${suffix}`;
        if (progress < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  function roundCard(r, passMark) {
    const status = r.status === 'locked' ? 'unlocked' : r.status;
    const label = { unlocked: 'Practice now', in_progress: 'Continue', failed: 'Retake round', passed: 'Practice again' }[status] || 'Practice now';
    const score = r.attempts ? `<b>${r.latestScore}%</b> latest, <b>${r.bestScore}%</b> best` : 'Not attempted yet';
    const barCls = status === 'passed' ? 'ok' : status === 'failed' ? 'bad' : '';
    const priorScores = (r.history || []).map(attempt => `${attempt.score}%`).join(', ');
    const displayNumber = r.displayNumber || r.roundNumber;
    return `<article class="card round-card ${status === 'passed' ? 'is-passed' : ''}" aria-label="Round ${displayNumber}">
      <div class="round-top"><span class="round-num">${displayNumber}</span>${statusBadge(status)}</div>
      <div><h3 class="round-title">${esc(r.title)}</h3><p class="muted small" style="margin:0">${esc(r.description)}</p><span class="badge purple round-difficulty">${esc(r.difficulty || 'Mixed difficulty')}</span></div>
      <div class="round-score"><span>${score}</span><span>${r.attempts} attempt${r.attempts === 1 ? '' : 's'}</span></div>
      ${priorScores ? `<div class="small muted">Attempt history: ${esc(priorScores)}</div>` : ''}
      <div class="progress ${barCls}" role="progressbar" aria-valuenow="${r.progress}" aria-valuemin="0" aria-valuemax="100"><span style="width:${r.progress}%"></span></div>
      <a class="btn ${status === 'passed' ? 'btn-outline' : 'btn-primary'} btn-block" href="${esc(r.page)}"><i data-lucide="${ICONS[r.roundNumber]}"></i>${label}</a>
    </article>`;
  }

  async function load() {
    try {
      let assistantState = 'greeting';
      const [stats, rounds, act, performance] = await Promise.all([
        api('GET', '/api/dashboard/stats'),
        api('GET', '/api/rounds'),
        api('GET', '/api/dashboard/activity'),
        api('GET', '/api/dashboard/performance')
      ]);
      const displayRounds = rounds.rounds.slice().sort((a, b) => a.displayNumber - b.displayNumber);
      const first = esc(stats.user.fullName.split(' ')[0]);
      const firstAvailablePage = (displayRounds.find(round => round.attempts === 0) || displayRounds[0]).page;
      if (window.JobSimCoaches) {
        if (stats.latestAssessment) assistantState = window.JobSimCoaches.setScore(stats.latestAssessment.percentage) || assistantState;
      }
      root.innerHTML = `
        <section class="card welcome"><div class="welcome-copy"><h1>Welcome back, ${first}</h1>
          <p>Choose any round in any order. Scores, feedback and retakes are tracked independently. ${stats.allPassed ? 'You have passed every round. Your report is ready.' : 'Pick up any round below.'}</p></div>
          <div class="welcome-illustration" data-state="${assistantState}">${window.JobSimAssistantMarkup ? window.JobSimAssistantMarkup().replace('loading="lazy"', 'loading="eager"') : '<img src="media/ai-interviewer.png" alt="Maya, your AI interview assistant" loading="eager">'}</div>
          <a class="btn btn-purple" href="${stats.allPassed ? 'results.html?final=1' : firstAvailablePage}">
            <i data-lucide="${stats.allPassed ? 'file-badge' : 'play'}"></i>${stats.allPassed ? 'View final report' : 'Choose a round'}</a></section>
        <section class="grid grid-4" style="margin-top:18px" aria-label="Performance statistics">
          <div class="card stat"><div class="ico"><i data-lucide="check-check"></i></div><div><div class="val">${stats.completedRounds}/4</div><div class="lbl">Rounds attempted</div></div></div>
          <div class="card stat"><div class="ico p"><i data-lucide="percent"></i></div><div><div class="val">${stats.averageScore}%</div><div class="lbl">Average best score</div></div></div>
          <div class="card stat"><div class="ico g"><i data-lucide="clipboard-check"></i></div><div><div class="val">${stats.assessmentsCompleted + stats.practiceAssessments}</div><div class="lbl">Attempts attended</div></div></div>
          <div class="card stat"><div class="ico o"><i data-lucide="gauge"></i></div><div style="flex:1"><div class="val">${stats.overallProgress}%</div><div class="lbl">Overall progress</div>
            <div class="progress" style="margin-top:6px"><span style="width:${stats.overallProgress}%"></span></div></div></div>
        </section>
        <div class="rounds-section-heading">
          <div class="section-title"><h2>Your four rounds</h2><span class="badge ${stats.allPassed ? 'passed' : 'purple'}">${esc(stats.readiness)}</span></div>
          <img class="dashboard-round-sticker" src="media/maya-stickers/welcome.png" alt="Maya welcomes you to the four interview rounds" loading="lazy">
        </div>
        <section class="grid grid-4">${displayRounds.map(r => roundCard(r)).join('')}</section>
        <section class="grid grid-2" style="margin-top:22px">
          <div class="card"><h2>Best score by round</h2><div class="chart-box"><canvas id="score-chart" aria-label="Bar chart of best scores per round" role="img"></canvas></div></div>
          <div class="card"><h2>Recent activity</h2>${act.activity.length ? `<div class="table-wrap"><table><thead><tr><th>Round</th><th>Score</th><th>Result</th><th>Date</th></tr></thead><tbody>
            ${act.activity.slice(0, 6).map(a => `<tr><td>${esc(a.roundName)}</td><td>${a.percentage}%</td><td>${statusBadge(a.passed ? 'passed' : 'failed')}</td><td>${fmtDate(a.completedAt)}</td></tr>`).join('')}</tbody></table></div>
            <p style="margin:12px 0 0"><a href="history.html">View full history</a></p>`             : emptyState('clipboard-list', 'No assessments yet', 'Choose any round to begin; your scores will appear here.', `<a class="btn btn-primary" href="${esc(firstAvailablePage)}">Choose a round</a>`)}</div>
        </section>
        <div class="section-title"><h2>Skill performance</h2><span class="badge purple">${esc(performance.readiness)}</span></div>
        <section class="grid grid-2">
          <div class="card"><h3>Skill-wise scores</h3>${performance.skills.length
            ? `<div class="chart-box"><canvas id="skill-chart" aria-label="Bar chart of skill scores" role="img"></canvas></div>`
            : emptyState('bar-chart-3', 'No skill scores yet', 'Complete a round to see your measured skill performance.')}</div>
          <div class="card"><h3>Performance snapshot</h3>
            <div class="kv" style="margin:14px 0">${performance.strongestTechnical ? `<div><b>${performance.strongestTechnical.score}%</b><span>Strongest technical subject: ${esc(performance.strongestTechnical.name)}</span></div>` : ''}
              ${performance.weakestTechnical ? `<div><b>${performance.weakestTechnical.score}%</b><span>Needs practice: ${esc(performance.weakestTechnical.name)}</span></div>` : ''}
              ${performance.bestRound ? `<div><b>${performance.bestRound.score}%</b><span>Best round: ${esc(performance.bestRound.name)}</span></div>` : ''}
              <div><b>${performance.overallPercentage}%</b><span>Average of completed rounds</span></div></div>
            <h3>Role matches</h3>${performance.roleRecommendations.length
              ? `<div class="role-match-list">${performance.roleRecommendations.slice(0, 3).map(match => `<div class="role-match"><div><strong>${esc(match.role)}</strong><span class="badge ${match.matchScore >= 75 ? 'passed' : 'purple'}">${esc(match.label)} · ${match.matchScore}%</span></div><p class="muted small">${esc(match.reason)}</p></div>`).join('')}</div>`
              : '<p class="muted">Complete a round to begin building role matches.</p>'}
            ${stats.allPassed ? '<a class="btn btn-outline btn-sm" href="results.html?final=1" style="margin-top:10px">View final report</a>' : '<p class="muted small" style="margin-top:10px">The final report is available after all four rounds are passed.</p>'}</div>
        </section>
        <section class="card" style="margin-top:18px"><h2>Quick actions</h2><div style="display:flex;gap:10px;flex-wrap:wrap">
          <a class="btn btn-primary" href="${firstAvailablePage}"><i data-lucide="play"></i>Choose a round</a>
          <a class="btn btn-outline" href="history.html"><i data-lucide="history"></i>View results</a>
          <a class="btn btn-outline" href="profile.html"><i data-lucide="user-round"></i>View profile</a>
          ${stats.allPassed ? '<a class="btn btn-outline" href="results.html?final=1"><i data-lucide="file-badge"></i>Final report</a>' : ''}</div></section>`;
      if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState(assistantState);
      animateStats();
      icons();
      if (window.Chart) {
        new Chart(document.getElementById('score-chart'), {
          type: 'bar',
          data: { labels: ['Aptitude', 'Technical', 'Programming', 'HR'], datasets: [{ label: 'Best score (%)', data: ['aptitude', 'technical', 'coding', 'hr'].map(key => stats.scoreChart.find(s => s.label === key).best), backgroundColor: ['#2447d6', '#38a9c5', '#2447d6', '#38a9c5'], borderRadius: 8 }] },
          options: { maintainAspectRatio: false, scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } } }, plugins: { legend: { display: false } } }
        });
        if (performance.skills.length) {
          new Chart(document.getElementById('skill-chart'), {
            type: 'bar',
            data: {
              labels: performance.skills.slice(0, 10).map(skill => skill.name),
              datasets: [{ label: 'Score (%)', data: performance.skills.slice(0, 10).map(skill => skill.score), backgroundColor: '#38a9c5', borderRadius: 8 }]
            },
            options: {
              indexAxis: 'y', maintainAspectRatio: false,
              scales: { x: { min: 0, max: 100, ticks: { callback: value => value + '%' } } },
              plugins: { legend: { display: false } }
            }
          });
        }
      }
    } catch (err) {
      root.innerHTML = emptyState('triangle-alert', 'Could not load your dashboard', err.message, '<button class="btn btn-primary" id="retry-btn">Try again</button>');
      document.getElementById('retry-btn').addEventListener('click', () => location.reload());
      icons(); toast(err.message, 'error');
    }
  }
  load();
})();
