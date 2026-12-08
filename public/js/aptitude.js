(function () {
  const { api, esc, initShell, icons, toast, confirmDialog, setLoading } = JobSim;
  if (!initShell('aptitude')) return;
  const stage = document.getElementById('stage');
  const STORE = 'jobsim_apt_answers';
  let questions = [], answers = {}, current = 0, endAt = 0, timerId = null, submitting = false, voice = null, roundAnnounced = false;
  const pageParams = new URLSearchParams(location.search);
  const practice = pageParams.get('mode') === 'practice';
  JobSim.setInterviewMode(practice ? 'practice' : 'complete', practice ? 1 : undefined, pageParams.get('new') === '1');
  if (pageParams.has('new')) { pageParams.delete('new'); history.replaceState(null, '', location.pathname + (pageParams.toString() ? '?' + pageParams.toString() : '')); }

  async function init() {
    try {
      const { round, passMark } = await RoundIntro.status(1);
      stage.innerHTML = RoundIntro.introHtml({
        roundNumber: 1, title: 'Aptitude', intro: 'Quantitative aptitude, logical reasoning and verbal ability in one timed test.', round, passMark,
        facts: [['clock', 'Time limit', '20 minutes'], ['list-checks', 'Questions', '20 questions'], ['target', 'Pass mark', passMark + '%']],
        rules: ['Each question has four options and exactly one correct answer.', 'You can move between questions and change answers until you submit.', 'The test submits automatically when the timer reaches zero.', 'Correct answers and explanations are shown after you submit.', 'If you refresh the page, the timer keeps running on the server.']
      });
      icons();
      document.getElementById('begin-btn').addEventListener('click', begin);
    } catch (e) { stage.innerHTML = `<div class="card">${JobSim.emptyState('triangle-alert', 'Could not load this round', e.message, '<a class="btn btn-primary" href="dashboard.html">Back to dashboard</a>')}</div>`; icons(); }
  }

  async function begin() {
    const btn = document.getElementById('begin-btn');
    setLoading(btn, true, 'Starting');
    try {
      const started = await api('POST', '/api/rounds/1/start');
      if (practice) JobSim.setPracticeAttemptId(started.practiceAttemptId);
      const data = await api('GET', '/api/aptitude/questions');
      questions = data.questions;
      voiceIntro = `Round 1: Aptitude. ${data.durationSeconds / 60} minutes. You will answer numerical ability, logical reasoning and verbal ability questions. Choose one answer for each question. You may move between questions until you end the round.`;
      const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      const sig = questions.map(q => q.id).join(',');
      answers = data.savedAnswers || (saved && saved.sig === sig ? saved.answers : {});
      current = 0; roundAnnounced = false;
      endAt = Date.now() + data.remainingSeconds * 1000;
      render(sig);
      timerId = setInterval(tick, 500);
      tick();
    } catch (e) { toast(e.message, 'error'); setLoading(btn, false); }
  }

  let saveTimer = null;
  const save = () => sessionStorage.setItem(STORE, JSON.stringify({ sig: questions.map(q => q.id).join(','), answers }));
  function persistAnswers(immediate) {
    if (saveTimer) clearTimeout(saveTimer);
    const run = () => api('PUT', '/api/rounds/1/answers', { answers });
    if (immediate) return run();
    saveTimer = setTimeout(() => run().catch(error => toast(error.message, 'error')), 400);
  }
  const answeredCount = () => Object.keys(answers).length;
  const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  let voiceIntro = '';

  function readQuestion() {
    const q = questions[current];
    if (voice) voice.speak(`Question ${current + 1}. ${q.question}`);
  }

  function readOptions() {
    const q = questions[current];
    if (voice) voice.speak(q.options.map((option, i) => `Option ${'ABCD'[i]}. ${option}`).join(' '));
  }

  function selectSpokenOption(text) {
    const q = questions[current];
    const normalized = text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
    const letter = normalized.match(/\b(?:option|answer|choice)\s+([abcd])\b/) || normalized.match(/^\s*([abcd])\b/);
    let selected = letter ? 'ABCD'.indexOf(letter[1].toUpperCase()) : -1;
    if (selected < 0) selected = q.options.findIndex(option => normalized.includes(option.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim()));
    if (selected < 0) {
      if (voice) voice.setStatus('I could not match that to an option. Say option A, B, C or D, or choose an option on screen.');
      return;
    }
    answers[q.id] = selected;
    save();
    persistAnswers();
    stage.querySelectorAll('.option').forEach(button => {
      const isSelected = Number(button.dataset.i) === selected;
      button.classList.toggle('selected', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    });
    const counter = stage.querySelector('.test-bar .muted');
    if (counter) counter.textContent = `Question ${current + 1} of ${questions.length} · ${answeredCount()} answered`;
    if (voice) voice.setStatus(`Selected option ${'ABCD'[selected]}.`);
  }

  function tick() {
    const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
    const el = document.getElementById('timer');
    if (el) { el.textContent = fmt(left); el.parentElement.classList.toggle('low', left <= 120); }
    if (left <= 0 && !submitting) { clearInterval(timerId); toast('Time is up. Submitting your answers.', 'warn'); submit(true); }
  }

  function render() {
    if (voice) voice.stop();
    const q = questions[current];
    const pct = Math.round((answeredCount() / questions.length) * 100);
    if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('curious');
    stage.innerHTML = `
      <div id="voice-tools"></div>
      <div class="test-bar"><div><strong>Aptitude Round</strong><div class="muted small">Question ${current + 1} of ${questions.length} &middot; ${answeredCount()} answered</div></div>
        <div style="flex:1;min-width:140px;max-width:340px"><div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div></div>
        <span class="timer" aria-live="off"><i data-lucide="clock"></i><span id="timer">--:--</span></span></div>
      <div class="test-layout">
        <section class="card"><span class="tag">${esc(q.category)}</span>
          <p class="q-text">${esc(q.question)}</p>
          <div role="group" aria-label="Answer options">${q.options.map((o, i) => `<button type="button" class="option ${answers[q.id] === i ? 'selected' : ''}" data-i="${i}" aria-pressed="${answers[q.id] === i}"><span class="key">${'ABCD'[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>
          <div class="q-nav"><button class="btn btn-outline" id="prev" ${current === 0 ? 'disabled' : ''}><i data-lucide="chevron-left"></i>Previous</button>
            <div style="display:flex;gap:10px;flex-wrap:wrap">
              ${answers[q.id] !== undefined ? '<button class="btn btn-ghost" id="clear">Clear answer</button>' : ''}
              ${current < questions.length - 1 ? '<button class="btn btn-primary" id="next">Next<i data-lucide="chevron-right"></i></button>' : '<button class="btn btn-purple" id="finish"><i data-lucide="send"></i>Submit test</button>'}</div></div></section>
        <aside class="card"><h3>Questions</h3><div class="palette">${questions.map((x, i) => `<button type="button" data-go="${i}" class="${i === current ? 'current' : answers[x.id] !== undefined ? 'answered' : ''}" aria-label="Question ${i + 1}${answers[x.id] !== undefined ? ', answered' : ''}">${i + 1}</button>`).join('')}</div>
          <div class="legend"><span><i style="background:var(--royal)"></i>Current</span><span><i style="background:#c7d3f8"></i>Answered</span><span><i style="background:#e6eaf4"></i>Not answered</span></div>
          <button class="btn btn-purple btn-block" id="submit-side" style="margin-top:16px"><i data-lucide="send"></i>Submit test</button></aside>
      </div>`;
    icons(); tick();
    voice = JobSimVoice.create(document.getElementById('voice-tools'), {
      getQuestion: () => `Question ${current + 1}. ${questions[current].question}`,
      getOptions: () => questions[current].options.map((option, i) => `Option ${'ABCD'[i]}. ${option}`).join(' '),
      onTranscript: selectSpokenOption,
      onListening: listening => { if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState(listening ? 'listening' : 'curious'); },
      onError: message => toast(message, 'warn')
    });
    if (!roundAnnounced) { roundAnnounced = true; voice.speak(voiceIntro, readQuestion); }
    else readQuestion();
    stage.querySelectorAll('.option').forEach(b => b.addEventListener('click', () => { answers[q.id] = Number(b.dataset.i); save(); persistAnswers(); render(); }));
    const on = (id, fn) => { const e = document.getElementById(id); if (e) e.addEventListener('click', fn); };
    on('prev', () => { current--; render(); }); on('next', () => { current++; render(); });
    on('clear', () => { delete answers[q.id]; save(); render(); });
    on('finish', () => submit(false)); on('submit-side', () => submit(false));
    stage.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { current = Number(b.dataset.go); render(); }));
  }

  async function submit(auto) {
    if (submitting) return;
    if (!auto) {
      const left = questions.length - answeredCount();
      const ok = await confirmDialog({ title: 'Submit your test?', message: left ? `You have ${left} unanswered question${left === 1 ? '' : 's'}. You cannot change answers after submitting.` : 'You have answered every question. You cannot change answers after submitting.', confirmText: 'Submit test' });
      if (!ok) return;
    }
    submitting = true; clearInterval(timerId);
    try {
      await persistAnswers(true);
      const res = await api('POST', '/api/aptitude/submit', { answers });
      sessionStorage.removeItem(STORE);
      JobSim.setInterviewMode('complete');
      location.href = 'results.html?id=' + res.resultId;
    } catch (e) {
      submitting = false;
      toast(e.message, 'error');
      if (e.status === 409) setTimeout(() => (location.href = 'dashboard.html'), 2500);
      else timerId = setInterval(tick, 500);
    }
  }
  window.addEventListener('beforeunload', e => { if (questions.length && !submitting) { e.preventDefault(); e.returnValue = ''; } });
  init();
})();
