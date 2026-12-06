/* Shared helper for the four round pages: loads round status, renders intro/locked screens, and starts an attempt. */
window.RoundIntro = (function () {
  const { api, esc, icons, statusBadge } = JobSim;

  async function status(roundNumber) {
    const data = await api('GET', '/api/rounds');
    return { round: data.rounds.find(r => r.roundNumber === roundNumber), passMark: data.passMark, rounds: data.rounds };
  }

  function lockedHtml(roundNumber) {
    return `<div class="card">${JobSim.emptyState('lock', `Round ${roundNumber} is locked`, `Pass Round ${roundNumber - 1} with the required score to unlock this round. The server checks this on every request.`, '<a class="btn btn-primary" href="dashboard.html">Back to dashboard</a>')}</div>`;
  }

  // facts: [[icon, label, value]]
  function introHtml({ roundNumber, title, intro, rules, facts, round, passMark, startLabel }) {
    return `<div class="page-head"><div><h1>Round ${roundNumber}: ${esc(title)}</h1><p>${esc(intro)}</p></div>${statusBadge(round.status)}</div>
      <div class="card">
        ${round.status === 'failed' ? `<div class="callout bad">Your last score was ${round.latestScore}%, below the ${passMark}% pass mark. Review the feedback in your history, then retake the round.</div>` : ''}
        ${round.status === 'passed' ? `<div class="callout ok">You have already passed this round (best ${round.bestScore}%). You can practise again; your qualification stays.</div>` : ''}
        <div class="grid grid-3" style="margin-bottom:18px">${facts.map(f => `<div class="stat"><div class="ico"><i data-lucide="${f[0]}"></i></div><div><div class="val" style="font-size:1.2rem">${esc(f[2])}</div><div class="lbl">${esc(f[1])}</div></div></div>`).join('')}</div>
        <h3>Before you begin</h3><ul class="list-clean muted">${rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
        <div style="display:flex;gap:10px;margin-top:20px;flex-wrap:wrap"><button class="btn btn-primary" id="begin-btn"><i data-lucide="play"></i>${esc(startLabel || (round.status === 'in_progress' ? 'Continue attempt' : 'Begin round'))}</button><a class="btn btn-outline" href="dashboard.html">Back to dashboard</a></div>
      </div>`;
  }

  return { status, lockedHtml, introHtml };
})();
