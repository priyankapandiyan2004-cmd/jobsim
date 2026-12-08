/* Shared one-question-at-a-time UI for technical and role-based interview rounds. */
window.Interview = function (cfg) {
  const { api, esc, initShell, icons, toast, confirmDialog, setLoading } = JobSim;
  if (!initShell(cfg.nav)) return;
  const stage = document.getElementById('stage');
  const STORE = 'jobsim_' + cfg.key + '_answers';
  let questions = [], answers = {}, current = 0, method = 'rubric', submitting = false, evaluating = false, voice = null, role = '', voiceIntro = '', roundRead = false;
  const pageParams = new URLSearchParams(location.search);
  const practice = pageParams.get('mode') === 'practice';
  JobSim.setInterviewMode(practice ? 'practice' : 'complete', practice ? cfg.round : undefined, pageParams.get('new') === '1');
  if (pageParams.has('new')) { pageParams.delete('new'); history.replaceState(null, '', location.pathname + (pageParams.toString() ? '?' + pageParams.toString() : '')); }

  async function init() {
    try {
      const { round, passMark } = await RoundIntro.status(cfg.round);
      stage.innerHTML = RoundIntro.introHtml({ roundNumber: cfg.round, displayNumber: cfg.displayRound, title: cfg.title, intro: cfg.intro, round, passMark, facts: cfg.facts(passMark), rules: cfg.rules });
      if (cfg.roleOptions) {
        const rules = stage.querySelector('.list-clean');
        rules.insertAdjacentHTML('beforebegin', `<div class="field role-select"><label for="interview-role">Choose your target role</label><select id="interview-role">${cfg.roleOptions.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('')}</select><p class="hint">The first five questions and their evaluation will focus on this role.</p></div>`);
        const user = JobSim.getUser();
        const preferred = user && user.profile && user.profile.preferredRole;
        if (cfg.roleOptions.includes(preferred)) document.getElementById('interview-role').value = preferred;
      }
      icons();
      document.getElementById('begin-btn').addEventListener('click', begin);
    } catch (e) { stage.innerHTML = `<div class="card">${JobSim.emptyState('triangle-alert', 'Could not load this round', e.message, '<a class="btn btn-primary" href="dashboard.html">Back to dashboard</a>')}</div>`; icons(); }
  }

  async function begin() {
    const btn = document.getElementById('begin-btn');
    setLoading(btn, true, 'Starting');
    try {
      const selectedRole = cfg.roleOptions ? document.getElementById('interview-role').value : undefined;
      const started = await api('POST', `/api/rounds/${cfg.round}/start`, selectedRole ? { role: selectedRole } : undefined);
      if (practice) JobSim.setPracticeAttemptId(started.practiceAttemptId);
      role = started.role || selectedRole || '';
      const data = await api('GET', `/api/${cfg.key}/questions`);
      questions = data.questions; method = data.evaluationMethod; role = data.role || role;
      const sig = questions.map(q => q.id).join(',');
      const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      answers = data.savedAnswers || (saved && saved.sig === sig ? saved.answers : {});
      current = 0;
      roundRead = false;
      voiceIntro = `Round ${cfg.displayRound || cfg.round}: ${cfg.title}. ${cfg.intro} ${cfg.rules.join(' ')} ${role ? `Your selected role is ${role}.` : ''} There is no fixed time limit.`;
      render();
    } catch (e) { toast(e.message, 'error'); setLoading(btn, false); }
  }

  const save = () => sessionStorage.setItem(STORE, JSON.stringify({ sig: questions.map(q => q.id).join(','), answers }));
  let saveTimer = null;
  function persistAnswers(immediate) {
    if (saveTimer) clearTimeout(saveTimer);
    const run = () => api('PUT', `/api/rounds/${cfg.round}/answers`, { answers });
    if (immediate) return run();
    saveTimer = setTimeout(() => run().catch(error => toast(error.message, 'error')), 500);
  }
  const wc = t => (t.trim() ? t.trim().split(/\s+/).length : 0);
  const answered = () => questions.filter(q => (answers[q.id] || '').trim()).length;

  function render() {
    if (voice) voice.stop();
    const q = questions[current];
    const pct = Math.round((answered() / questions.length) * 100);
    if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('curious');
    stage.innerHTML = `
      <div class="page-head"><div><h1>${esc(cfg.title)}</h1><p>Question ${current + 1} of ${questions.length} &middot; ${answered()} answered${role ? ` &middot; ${esc(role)}` : ''}</p></div>
        <span class="badge purple" title="How your answers will be scored">Evaluation: ${esc(method.startsWith('ai') ? 'AI (rubric fallback)' : 'Rubric-based')}</span></div>
      <div class="progress" style="margin-bottom:16px" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
      <div id="voice-tools"></div>
      <div class="test-layout"><section class="card"><span class="tag">${esc(q.category)}</span><p class="q-text">${esc(q.question)}</p>
        <label for="ans" class="muted small">Your answer</label>
        <textarea id="ans" maxlength="4000" placeholder="${esc(cfg.placeholder)}">${esc(answers[q.id] || '')}</textarea>
        <div class="word-count" id="wc">${wc(answers[q.id] || '')} words</div>
        <div id="evaluation-feedback" aria-live="polite"></div>
        <div class="q-nav"><button class="btn btn-primary" id="evaluate-next" ${!(answers[q.id] || '').trim() ? 'disabled' : ''}><i data-lucide="sparkles"></i>${current < questions.length - 1 ? 'Evaluate & next' : 'Evaluate answer'}</button>
          <button class="btn btn-outline" id="end-interview"><i data-lucide="flag"></i>End interview</button></div>
        <div class="q-nav"><button class="btn btn-outline" id="prev" ${current === 0 ? 'disabled' : ''}><i data-lucide="chevron-left"></i>Previous</button>
          ${current < questions.length - 1 ? '<button class="btn btn-primary" id="next">Next<i data-lucide="chevron-right"></i></button>' : '<button class="btn btn-purple" id="finish"><i data-lucide="send"></i>End interview & see results</button>'}</div></section>
        <aside class="card"><h3>Questions</h3><div class="palette">${questions.map((x, i) => `<button type="button" data-go="${i}" class="${i === current ? 'current' : (answers[x.id] || '').trim() ? 'answered' : ''}" aria-label="Question ${i + 1}">${i + 1}</button>`).join('')}</div>
          <div class="callout info small" style="margin-top:14px">${esc(cfg.tip)}</div>
          <button class="btn btn-purple btn-block" id="submit-side"><i data-lucide="send"></i>End interview & see results</button></aside></div>`;
    icons();
    const ta = document.getElementById('ans');
    let recordingBase = ta.value;
    voice = JobSimVoice.create(document.getElementById('voice-tools'), {
      getQuestion: () => `Question ${current + 1}. ${questions[current].question}`,
      onListening: listening => {
        if (listening) recordingBase = ta.value;
        if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState(listening ? 'listening' : 'curious');
      },
      onTranscript: text => {
        ta.value = `${recordingBase}${recordingBase && !/\s$/.test(recordingBase) ? ' ' : ''}${text}`;
        answers[q.id] = ta.value; save();
        persistAnswers();
        document.getElementById('wc').textContent = wc(ta.value) + ' words';
        document.getElementById('evaluate-next').disabled = !ta.value.trim();
      },
      onInterim: text => {
        if (text) document.getElementById('voice-tools').querySelector('[data-voice-transcript]').textContent = `${ta.value} ${text}`.trim();
      },
      onError: message => toast(message, 'warn')
    });
    voice.speak(`${roundRead ? '' : voiceIntro + ' ' }Question ${current + 1}. ${q.question}`);
    roundRead = true;
    ta.addEventListener('input', () => {
      answers[q.id] = ta.value; save();
      persistAnswers();
      document.getElementById('wc').textContent = wc(ta.value) + ' words';
      document.getElementById('evaluate-next').disabled = !ta.value.trim();
    });
    const on = (id, fn) => { const e = document.getElementById(id); if (e) e.addEventListener('click', fn); };
    on('prev', () => { current--; render(); window.scrollTo(0, 0); });
    on('next', () => { current++; render(); window.scrollTo(0, 0); });
    on('finish', submit); on('submit-side', submit); on('end-interview', submit);
    on('evaluate-next', evaluateCurrent);
    stage.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { current = Number(b.dataset.go); render(); }));
  }

  async function evaluateCurrent() {
    if (evaluating || !questions[current] || !(answers[questions[current].id] || '').trim()) return;
    evaluating = true;
    const button = document.getElementById('evaluate-next');
    setLoading(button, true, 'Evaluating');
    try {
      const q = questions[current];
      if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('thinking');
      await persistAnswers(true);
      const data = await api('POST', `/api/${cfg.key}/evaluate`, { questionId: q.id, answer: answers[q.id] });
      const ev = data.evaluation;
      if (window.JobSimCoaches) window.JobSimCoaches.setScore(ev.score);
      const feedback = document.getElementById('evaluation-feedback');
      feedback.innerHTML = `<div class="feedback-box"><strong>${esc(data.evaluationMethod === 'ai' ? 'AI evaluation' : 'Answer feedback')} &middot; ${ev.score}/100</strong><p style="margin:5px 0 0">${esc(ev.feedback)}</p></div>`;
      if (data.evaluationNote) feedback.insertAdjacentHTML('beforeend', `<p class="muted small">${esc(data.evaluationNote)}</p>`);
      if (current < questions.length - 1) {
        let moved = false;
        const advance = () => {
          if (moved) return;
          moved = true;
          current++; evaluating = false; render(); window.scrollTo(0, 0);
        };
        const timer = window.setTimeout(advance, 20000);
        voice.speak(`Your answer scored ${ev.score} out of 100. ${ev.feedback} Moving to the next question.`, () => {
          window.clearTimeout(timer);
          advance();
        });
      } else {
        evaluating = false;
        setLoading(button, false);
      }
    } catch (e) {
      evaluating = false;
      if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('supportive');
      setLoading(button, false);
      toast(e.message, 'error');
    }
  }

  async function submit() {
    if (submitting) return;
    const empty = questions.length - answered();
    if (!answered()) { toast('Write or speak at least one answer before ending the interview.', 'warn'); return; }
    const ok = await confirmDialog({ title: 'End this interview?', message: empty ? `${empty} question${empty === 1 ? ' is' : 's are'} blank and will score zero. You cannot edit answers after ending.` : 'You cannot edit answers after ending.', confirmText: 'End interview' });
    if (!ok) return;
    submitting = true;
    const btns = [document.getElementById('finish'), document.getElementById('submit-side'), document.getElementById('end-interview')];
    btns.forEach(b => b && setLoading(b, true, 'Evaluating'));
    try {
      await persistAnswers(true);
      const res = await api('POST', `/api/${cfg.key}/submit`, { answers: questions.map(q => ({ questionId: q.id, answer: answers[q.id] || '' })) });
      if (voice) voice.stop();
      sessionStorage.removeItem(STORE);
      JobSim.setInterviewMode('complete');
      location.href = 'results.html?id=' + res.resultId;
    } catch (e) {
      submitting = false;
      btns.forEach(b => b && setLoading(b, false));
      toast(e.message, 'error');
      if (e.status === 409) setTimeout(() => (location.href = 'dashboard.html'), 2500);
    }
  }
  window.addEventListener('beforeunload', e => { if (questions.length && !submitting) { e.preventDefault(); e.returnValue = ''; } });
  init();
};
