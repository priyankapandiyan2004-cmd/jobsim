/* Shared helper for the four independently accessible round pages. */
window.RoundIntro = (function () {
  const { api, esc, icons, statusBadge } = JobSim;

  async function status(roundNumber) {
    const data = await api('GET', '/api/rounds');
    const round = data.rounds.find(r => r.roundNumber === roundNumber);
    if (!round) throw new Error(`Round ${roundNumber} is unavailable.`);
    if (round.status === 'locked') round.status = 'unlocked';
    if (new URLSearchParams(location.search).get('mode') === 'practice') round.status = 'unlocked';
    return { round, passMark: data.passMark, rounds: data.rounds };
  }

  // facts: [[icon, label, value]]
  function introHtml({ roundNumber, displayNumber, title, intro, rules, facts, round, passMark, startLabel }) {
    const practice = new URLSearchParams(location.search).get('mode') === 'practice';
    const practiceLink = practice
      ? '<span class="badge purple" aria-label="Independent practice mode">Individual practice</span>'
      : `<a class="btn btn-outline" href="${esc(location.pathname)}?mode=practice&new=1">Practice this round independently</a>`;
    return `<div class="page-head"><div><h1>Round ${displayNumber || roundNumber}: ${esc(title)}</h1><p>${esc(intro)}</p></div>${statusBadge(round.status)}</div>
      <div class="card">
        ${round.status === 'failed' ? `<div class="callout bad">Your last score was ${round.latestScore}%, below the ${passMark}% pass mark. Review the feedback in your history, then retake the round.</div>` : ''}
        ${round.status === 'passed' ? `<div class="callout ok">You have already passed this round (best ${round.bestScore}%). You can practise again; your qualification stays.</div>` : ''}
        ${practice ? '<div class="callout info">This is an independent practice attempt. Its score is saved separately from your round progress.</div>' : ''}
        <div class="grid grid-3" style="margin-bottom:18px">${facts.map(f => `<div class="stat"><div class="ico"><i data-lucide="${f[0]}"></i></div><div><div class="val" style="font-size:1.2rem">${esc(f[2])}</div><div class="lbl">${esc(f[1])}</div></div></div>`).join('')}</div>
        <h3>Before you begin</h3><ul class="list-clean muted">${rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
        <div class="round-intro-actions" style="display:flex;gap:10px;margin-top:20px;flex-wrap:wrap"><button class="btn btn-primary" id="begin-btn"><i data-lucide="play"></i>${esc(startLabel || (round.status === 'in_progress' ? 'Continue attempt' : 'Begin round'))}</button>${practiceLink}<a class="btn btn-outline" href="dashboard.html">Back to dashboard</a></div>
      </div>`;
  }

  return { status, introHtml };
})();
