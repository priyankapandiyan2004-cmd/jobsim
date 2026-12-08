(function () {
  const { api, esc, initShell, icons, fmtDate, statusBadge, emptyState } = JobSim;
  if (!initShell('history')) return;
  const list = document.getElementById('list');
  api('GET', '/api/results/history').then(({ results }) => {
    if (results.length && window.JobSimCoaches) window.JobSimCoaches.setScore(results[0].percentage);
    list.innerHTML = results.length ? `<div class="table-wrap"><table><thead><tr><th>Round</th><th>Score</th><th>Performance</th><th>Pass mark</th><th>Result</th><th>Date</th><th></th></tr></thead><tbody>
      ${results.map(r => `<tr><td>Round ${r.displayRoundNumber || r.roundNumber}: ${esc(r.roundName)}</td><td><b>${r.percentage}%</b></td><td>${esc(r.performance)}</td><td>${r.passMark}%</td><td>${statusBadge(r.passed ? 'passed' : 'failed')}</td><td>${fmtDate(r.completedAt)}</td><td><a class="btn btn-outline btn-sm" href="results.html?id=${esc(r.id)}">View</a></td></tr>`).join('')}</tbody></table></div>`
      : emptyState('clipboard-list', 'No assessments yet', 'Submit a round and it will appear here with its score and feedback.', '<a class="btn btn-primary" href="dashboard.html">Go to dashboard</a>');
    icons();
  }).catch(e => { list.innerHTML = emptyState('triangle-alert', 'Could not load history', e.message); icons(); });
})();
