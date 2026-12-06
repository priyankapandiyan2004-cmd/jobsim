/* Shared interview UI for Round 3 (technical) and Round 4 (HR): one question at a time, text answers. */
window.Interview = function (cfg) {
  const { api, esc, initShell, icons, toast, confirmDialog, setLoading } = JobSim;
  if (!initShell(cfg.nav)) return;
  const stage = document.getElementById('stage');
  const STORE = 'jobsim_' + cfg.key + '_answers';
  let questions = [], answers = {}, current = 0, method = 'rubric', submitting = false;

  async function init() {
    try {
      const { round, passMark } = await RoundIntro.status(cfg.round);
      if (round.status === 'locked') { stage.innerHTML = RoundIntro.lockedHtml(cfg.round); icons(); return; }
      stage.innerHTML = RoundIntro.introHtml({ roundNumber: cfg.round, title: cfg.title, intro: cfg.intro, round, passMark, facts: cfg.facts(passMark), rules: cfg.rules });
      icons();
      document.getElementById('begin-btn').addEventListener('click', begin);
    } catch (e) { stage.innerHTML = `<div class="card">${JobSim.emptyState('triangle-alert', 'Could not load this round', e.message, '<a class="btn btn-primary" href="dashboard.html">Back to dashboard</a>')}</div>`; icons(); }
  }

  async function begin() {
    const btn = document.getElementById('begin-btn');
    setLoading(btn, true, 'Starting');
    try {
      await api('POST', `/api/rounds/${cfg.round}/start`);
      const data = await api('GET', `/api/${cfg.key}/questions`);
      questions = data.questions; method = data.evaluationMethod;
      const sig = questions.map(q => q.id).join(',');
      const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      answers = saved && saved.sig === sig ? saved.answers : {};
      current = 0; render();
    } catch (e) { toast(e.message, 'error'); setLoading(btn, false); }
  }

  const save = () => sessionStorage.setItem(STORE, JSON.stringify({ sig: questions.map(q => q.id).join(','), answers }));
  const wc = t => (t.trim() ? t.trim().split(/\s+/).length : 0);
  const answered = () => questions.filter(q => (answers[q.id] || '').trim()).length;

  function render() {
    const q = questions[current];
    const pct = Math.round((answered() / questions.length) * 100);
    stage.innerHTML = `
      <div class="page-head"><div><h1>${esc(cfg.title)}</h1><p>Question ${current + 1} of ${questions.length} &middot; ${answered()} answered</p></div>
        <span class="badge purple" title="How your answers will be scored">Evaluation: ${esc(method.startsWith('ai') ? 'AI (rubric fallback)' : 'Rubric-based')}</span></div>
      <div class="progress" style="margin-bottom:16px" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
      <div class="test-layout"><section class="card"><span class="tag">${esc(q.category)}</span><p class="q-text">${esc(q.question)}</p>
        <label for="ans" class="muted small">Your answer</label>
        <textarea id="ans" maxlength="4000" placeholder="${esc(cfg.placeholder)}">${esc(answers[q.id] || '')}</textarea>
        <div class="word-count" id="wc">${wc(answers[q.id] || '')} words</div>
        <div class="q-nav"><button class="btn btn-outline" id="prev" ${current === 0 ? 'disabled' : ''}><i data-lucide="chevron-left"></i>Previous</button>
          ${current < questions.length - 1 ? '<button class="btn btn-primary" id="next">Next<i data-lucide="chevron-right"></i></button>' : '<button class="btn btn-purple" id="finish"><i data-lucide="send"></i>Submit answers</button>'}</div></section>
        <aside class="card"><h3>Questions</h3><div class="palette">${questions.map((x, i) => `<button type="button" data-go="${i}" class="${i === current ? 'current' : (answers[x.id] || '').trim() ? 'answered' : ''}" aria-label="Question ${i + 1}">${i + 1}</button>`).join('')}</div>
          <div class="callout info small" style="margin-top:14px">${esc(cfg.tip)}</div>
          <button class="btn btn-purple btn-block" id="submit-side"><i data-lucide="send"></i>Submit answers</button></aside></div>`;
    icons();
    const ta = document.getElementById('ans');
    ta.addEventListener('input', () => { answers[q.id] = ta.value; save(); document.getElementById('wc').textContent = wc(ta.value) + ' words'; });
    const on = (id, fn) => { const e = document.getElementById(id); if (e) e.addEventListener('click', fn); };
    on('prev', () => { current--; render(); window.scrollTo(0, 0); }); on('next', () => { current++; render(); window.scrollTo(0, 0); });
    on('finish', submit); on('submit-side', submit);
    stage.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { current = Number(b.dataset.go); render(); }));
  }

  async function submit() {
    if (submitting) return;
    const empty = questions.length - answered();
    if (!answered()) { toast('Write at least one answer before submitting.', 'warn'); return; }
    const ok = await confirmDialog({ title: 'Submit your answers?', message: empty ? `${empty} question${empty === 1 ? ' is' : 's are'} blank and will score zero. You cannot edit answers after submitting.` : 'You cannot edit answers after submitting.', confirmText: 'Submit answers' });
    if (!ok) return;
    submitting = true;
    const btns = [document.getElementById('finish'), document.getElementById('submit-side')];
    btns.forEach(b => b && setLoading(b, true, 'Evaluating'));
    try {
      const res = await api('POST', `/api/${cfg.key}/submit`, { answers: questions.map(q => ({ questionId: q.id, answer: answers[q.id] || '' })) });
      sessionStorage.removeItem(STORE);
      location.href = 'results.html?id=' + res.resultId;
    } catch (e) { submitting = false; btns.forEach(b => b && setLoading(b, false)); toast(e.message, 'error'); if (e.status === 409) setTimeout(() => (location.href = 'dashboard.html'), 2500); }
  }
  window.addEventListener('beforeunload', e => { if (questions.length && !submitting) { e.preventDefault(); e.returnValue = ''; } });
  init();
};
