(function () {
  const { api, esc, initShell, icons, fmtDate, statusBadge, emptyState, toast } = JobSim;
  const user = initShell('dashboard');
  if (!user) return;
  const root = document.getElementById('dash');
  const ICONS = { 1: 'brain', 2: 'code-2', 3: 'messages-square', 4: 'users' };

  function roundCard(r, passMark) {
    const locked = r.status === 'locked';
    const label = { unlocked: 'Start round', in_progress: 'Continue', failed: 'Retake round', passed: 'Practise again' }[r.status];
    const score = r.attempts ? `<b>${r.latestScore}%</b> latest, <b>${r.bestScore}%</b> best` : 'Not attempted yet';
    const barCls = r.status === 'passed' ? 'ok' : r.status === 'failed' ? 'bad' : '';
    return `<article class="card round-card ${locked ? 'is-locked' : ''} ${r.status === 'passed' ? 'is-passed' : ''}" aria-label="Round ${r.roundNumber}">
      <div class="round-top"><span class="round-num">${r.roundNumber}</span>${statusBadge(r.status)}</div>
      <div><h3 class="round-title">${esc(r.title)}</h3><p class="muted small" style="margin:0">${esc(r.description)}</p></div>
      <div class="round-score"><span>${score}</span><span>${r.attempts} attempt${r.attempts === 1 ? '' : 's'}</span></div>
      <div class="progress ${barCls}" role="progressbar" aria-valuenow="${r.progress}" aria-valuemin="0" aria-valuemax="100"><span style="width:${r.progress}%"></span></div>
      ${locked ? `<button class="btn btn-outline btn-block" disabled><i data-lucide="lock"></i>Pass Round ${r.roundNumber - 1} to unlock</button>`
        : `<a class="btn ${r.status === 'passed' ? 'btn-outline' : 'btn-primary'} btn-block" href="${esc(r.page)}"><i data-lucide="${ICONS[r.roundNumber]}"></i>${label}</a>`}
    </article>`;
  }

  async function load() {
    try {
      const [stats, rounds, act] = await Promise.all([api('GET', '/api/dashboard/stats'), api('GET', '/api/rounds'), api('GET', '/api/dashboard/activity')]);
      const first = esc(stats.user.fullName.split(' ')[0]);
      root.innerHTML = `
        <section class="card welcome"><div><h1>Welcome back, ${first}</h1>
          <p>Clear each round with at least ${stats.passMark}% to unlock the next. ${stats.allPassed ? 'You have cleared every round. Your report is ready.' : 'Pick up where you left off below.'}</p></div>
          <a class="btn btn-purple" href="${stats.allPassed ? 'results.html?final=1' : (rounds.rounds.find(r => !r.isQualified) || {}).page || 'aptitude.html'}">
            <i data-lucide="${stats.allPassed ? 'file-badge' : 'play'}"></i>${stats.allPassed ? 'View final report' : 'Start placement simulation'}</a></section>
        <section class="grid grid-4" style="margin-top:18px" aria-label="Performance statistics">
          <div class="card stat"><div class="ico"><i data-lucide="check-check"></i></div><div><div class="val">${stats.completedRounds}/4</div><div class="lbl">Rounds completed</div></div></div>
          <div class="card stat"><div class="ico p"><i data-lucide="percent"></i></div><div><div class="val">${stats.averageScore}%</div><div class="lbl">Average best score</div></div></div>
          <div class="card stat"><div class="ico g"><i data-lucide="clipboard-check"></i></div><div><div class="val">${stats.assessmentsCompleted}</div><div class="lbl">Assessments taken</div></div></div>
          <div class="card stat"><div class="ico o"><i data-lucide="gauge"></i></div><div style="flex:1"><div class="val">${stats.overallProgress}%</div><div class="lbl">Overall progress</div>
            <div class="progress" style="margin-top:6px"><span style="width:${stats.overallProgress}%"></span></div></div></div>
        </section>
        <div class="section-title"><h2>Your four rounds</h2><span class="badge ${stats.allPassed ? 'passed' : 'purple'}">${esc(stats.readiness)}</span></div>
        <section class="grid grid-4">${rounds.rounds.map(r => roundCard(r)).join('')}</section>
        <section class="grid grid-2" style="margin-top:22px">
          <div class="card"><h2>Best score by round</h2><div class="chart-box"><canvas id="score-chart" aria-label="Bar chart of best scores per round" role="img"></canvas></div></div>
          <div class="card"><h2>Recent activity</h2>${act.activity.length ? `<div class="table-wrap"><table><thead><tr><th>Round</th><th>Score</th><th>Result</th><th>Date</th></tr></thead><tbody>
            ${act.activity.slice(0, 6).map(a => `<tr><td>${esc(a.roundName)}</td><td>${a.percentage}%</td><td>${statusBadge(a.passed ? 'passed' : 'failed')}</td><td>${fmtDate(a.completedAt)}</td></tr>`).join('')}</tbody></table></div>
            <p style="margin:12px 0 0"><a href="history.html">View full history</a></p>` : emptyState('clipboard-list', 'No assessments yet', 'Start Round 1 and your scores will appear here.', '<a class="btn btn-primary" href="aptitude.html">Start Round 1</a>')}</div>
        </section>
        <section class="card" style="margin-top:18px"><h2>Quick actions</h2><div style="display:flex;gap:10px;flex-wrap:wrap">
          <a class="btn btn-primary" href="${(rounds.rounds.find(r => !r.isQualified) || rounds.rounds[0]).page}"><i data-lucide="play"></i>Start placement simulation</a>
          <a class="btn btn-outline" href="history.html"><i data-lucide="history"></i>View results</a>
          <a class="btn btn-outline" href="profile.html"><i data-lucide="user-round"></i>View profile</a>
          ${stats.allPassed ? '<a class="btn btn-outline" href="results.html?final=1"><i data-lucide="file-badge"></i>Final report</a>' : ''}</div></section>`;
      icons();
      if (window.Chart) {
        new Chart(document.getElementById('score-chart'), {
          type: 'bar',
          data: { labels: ['Aptitude', 'Coding', 'Technical', 'HR'], datasets: [{ label: 'Best score (%)', data: stats.scoreChart.map(s => s.best), backgroundColor: ['#2447d6', '#7c5cfc', '#2447d6', '#7c5cfc'], borderRadius: 8 }] },
          options: { maintainAspectRatio: false, scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' } } }, plugins: { legend: { display: false } } }
        });
      }
    } catch (err) {
      root.innerHTML = emptyState('triangle-alert', 'Could not load your dashboard', err.message, '<button class="btn btn-primary" id="retry-btn">Try again</button>');
      document.getElementById('retry-btn').addEventListener('click', () => location.reload());
      icons(); toast(err.message, 'error');
    }
  }
  load();
})();
