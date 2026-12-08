(function () {
  const { api, esc, initShell, icons, toast, confirmDialog, setLoading, fmtDate } = JobSim;
  if (!initShell('coding')) return;
  const stage = document.getElementById('stage');
  const STORE = 'jobsim_code_drafts';
  const STARTERS = {
    python: '# Read the input, solve the problem and print the answer.\nimport sys\nlines = sys.stdin.read().split("\\n")\n# lines[0] is the first input line, lines[1] the second (if any)\n\n# Write your code below\n',
    javascript: '// Read the input, solve the problem and print the answer.\nconst lines = require("fs").readFileSync(0, "utf8").split("\\n");\n// lines[0] is the first input line, lines[1] the second (if any)\n\n// Write your code below and print with console.log\n',
    java: 'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // Read input with sc.nextLine() or sc.nextInt()\n\n        // Write your code below and print with System.out.println\n    }\n}\n'
  };
  const CM_MODE = { python: 'python', javascript: 'javascript', java: 'text/x-java' };
  const LANG_LABEL = { python: 'Python', javascript: 'JavaScript', java: 'Java' };

  let problems = [], mode = 'demo', active = 0, lang = 'python', editor = null, drafts = {}, finishing = false;
  let voice = null;
  const pageParams = new URLSearchParams(location.search);
  const practice = pageParams.get('mode') === 'practice';
  JobSim.setInterviewMode(practice ? 'practice' : 'complete', practice ? 2 : undefined, pageParams.get('new') === '1');
  if (pageParams.has('new')) { pageParams.delete('new'); history.replaceState(null, '', location.pathname + (pageParams.toString() ? '?' + pageParams.toString() : '')); }
  try { drafts = JSON.parse(sessionStorage.getItem(STORE) || '{}'); } catch (e) { drafts = {}; }

  async function init() {
    try {
      const { round, passMark } = await RoundIntro.status(2);
      stage.innerHTML = RoundIntro.introHtml({
        roundNumber: 2, displayNumber: 3, title: 'Programming', intro: 'Solve programming problems in Java, JavaScript or Python.', round, passMark,
        facts: [['code-2', 'Problems', '5 problems'], ['languages', 'Languages', 'Java, JS, Python'], ['target', 'Pass mark', passMark + '%']],
        rules: ['Each problem is scored by the share of test cases your code passes. Round score = average of your best score on each problem.', 'Run Code tests the sample cases only. Submit Code checks every test case, including hidden ones, and saves the submission.', 'Programs read from standard input and print to standard output.', 'Click Finish round when you are done. Problems you skip count as zero.', 'Code runs in a sandbox (Judge0) on the server. If it is not configured, the page says so and uses a clearly labelled demo mode where code is NOT executed.']
      });
      icons();
      document.getElementById('begin-btn').addEventListener('click', begin);
    } catch (e) { stage.innerHTML = `<div class="card">${JobSim.emptyState('triangle-alert', 'Could not load this round', e.message, '<a class="btn btn-primary" href="dashboard.html">Back to dashboard</a>')}</div>`; icons(); }
  }

  async function begin() {
    const btn = document.getElementById('begin-btn');
    setLoading(btn, true, 'Starting');
    try {
      const started = await api('POST', '/api/rounds/2/start');
      if (practice) JobSim.setPracticeAttemptId(started.practiceAttemptId);
      const data = await api('GET', '/api/coding/problems');
      problems = data.problems; mode = data.executionMode; active = 0;
      renderWorkspace(data.notice);
    } catch (e) { toast(e.message, 'error'); setLoading(btn, false); }
  }

  const key = () => problems[active].id + ':' + lang;
  const code = () => (editor ? editor.getValue() : document.getElementById('code-fallback').value);
  function storeDraft() { if (!problems.length) return; drafts[key()] = code(); sessionStorage.setItem(STORE, JSON.stringify(drafts)); }

  function renderWorkspace(notice) {
    stage.innerHTML = `
      <div class="page-head"><div><h1>Programming Round</h1><p>Solve the problems below, then finish the round to get your score.</p></div>
        <button class="btn btn-purple" id="finish"><i data-lucide="flag"></i>Finish round</button></div>
    <div id="voice-tools"></div>
      ${mode === 'demo' ? `<div class="callout warn">${esc(notice || 'DEMO MODE: code is not executed.')} To run real tests, add JUDGE0_API_URL and JUDGE0_API_KEY to the server's .env file and restart.</div>` : '<div class="callout info">Code is executed in a Judge0 sandbox with time and memory limits.</div>'}
      <div class="problem-list" id="tabs"></div>
      <div class="code-layout"><section class="card" id="problem"></section>
        <section><div class="card"><div class="editor-bar"><div style="display:flex;gap:10px;align-items:center"><label for="lang" style="margin:0">Language</label>
          <select id="lang">${Object.keys(LANG_LABEL).map(l => `<option value="${l}" ${l === lang ? 'selected' : ''}>${LANG_LABEL[l]}</option>`).join('')}</select></div>
          <button class="btn btn-ghost btn-sm" id="reset"><i data-lucide="rotate-ccw"></i>Reset code</button></div>
          <div id="editor-host"></div>
          <div class="code-actions"><button class="btn btn-outline" id="run"><i data-lucide="play"></i>Run code</button><button class="btn btn-primary" id="submit"><i data-lucide="send"></i>Submit code</button></div></div>
          <div class="card" id="output"><h3>Output</h3><p class="muted small" style="margin:0">Run your code to see test case results here.</p></div>
          <div class="card" id="history"></div></section></div>`;
    icons();
    if (voice) voice.stop();
    voice = JobSimVoice.create(document.getElementById('voice-tools'), {
      listen: false,
      getQuestion: readProblem
    });
    voice.speak(`Round 3: Programming assessment. Solve practical programming tasks in Java, JavaScript or Python. ${mode === 'demo' ? 'Code execution is not configured; demo scores are provisional static checks and code is not run.' : 'Your code is executed against the visible and hidden tests.'} ${readProblem()}`);
    mountEditor();
    renderTabs(); renderProblem(); loadHistory();
    document.getElementById('lang').addEventListener('change', e => { storeDraft(); lang = e.target.value; setEditorContent(); });
    document.getElementById('reset').addEventListener('click', async () => { if (await confirmDialog({ title: 'Reset code?', message: 'This replaces your code with the starter template.', confirmText: 'Reset' })) { setEditorContent(true); } });
    document.getElementById('run').addEventListener('click', () => execute('run'));
    document.getElementById('submit').addEventListener('click', () => execute('submit'));
    document.getElementById('finish').addEventListener('click', finish);
  }

  function mountEditor() {
    const host = document.getElementById('editor-host');
    if (window.CodeMirror) {
      editor = CodeMirror(host, { value: '', mode: CM_MODE[lang], lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false, matchBrackets: true, autoCloseBrackets: true, extraKeys: { Tab: cm => cm.execCommand('insertSoftTab') } });
    } else {
      host.innerHTML = '<textarea id="code-fallback" class="code-fallback" spellcheck="false" aria-label="Code editor"></textarea>';
      toast('Code editor library did not load; using a plain text box.', 'warn');
    }
    setEditorContent();
  }

  function setEditorContent(reset) {
    const v = reset ? STARTERS[lang] : (drafts[key()] !== undefined ? drafts[key()] : STARTERS[lang]);
    if (editor) { editor.setOption('mode', CM_MODE[lang]); editor.setValue(v); editor.clearHistory(); setTimeout(() => editor.refresh(), 0); }
    else document.getElementById('code-fallback').value = v;
    if (reset) storeDraft();
  }

  function renderTabs() {
    const tabs = document.getElementById('tabs');
    tabs.innerHTML = problems.map((p, i) => `<button class="problem-tab ${i === active ? 'active' : ''}" data-i="${i}">${i + 1}. ${esc(p.title)}<span class="score ${p.bestScore === 100 ? 'full' : ''}">${p.bestScore}%</span></button>`).join('');
    tabs.querySelectorAll('.problem-tab').forEach(b => b.addEventListener('click', () => { storeDraft(); active = Number(b.dataset.i); renderTabs(); renderProblem(); setEditorContent(); document.getElementById('output').innerHTML = '<h3>Output</h3><p class="muted small" style="margin:0">Run your code to see test case results here.</p>'; loadHistory(); if (voice) voice.speak(readProblem()); }));
  }

  function readProblem() {
    if (!problems.length || !problems[active]) return 'No coding problem is currently selected.';
    const p = problems[active];
    return `Problem ${active + 1}. ${p.title}. ${p.description} Input: ${p.inputDescription} Output: ${p.outputDescription} Sample input: ${p.sampleInput}. Sample output: ${p.sampleOutput}.`;
  }

  function renderProblem() {
    const p = problems[active];
    if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('curious');
    document.getElementById('problem').innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><h2>${esc(p.title)}</h2><span class="badge purple">${esc(p.difficulty)}</span></div>
      <p>${esc(p.description)}</p>
      <h3>Input</h3><p class="muted">${esc(p.inputDescription)}</p><h3>Output</h3><p class="muted">${esc(p.outputDescription)}</p>
      <h3>Sample input</h3><div class="pre">${esc(p.sampleInput)}</div><h3>Sample output</h3><div class="pre">${esc(p.sampleOutput)}</div>
      <p class="muted small" style="margin:0">${p.totalTests} test cases in total (${p.visibleTests} visible, ${p.totalTests - p.visibleTests} hidden).</p>`;
  }

  function renderResults(res, title) {
    const out = document.getElementById('output');
    let head = '';
    if (res.mode === 'demo') head = `<div class="callout warn"><strong>Code was NOT executed.</strong> ${esc(res.message)}</div>`;
    const tests = (res.results || []).map(t => `<div class="tc ${t.status.startsWith('Not executed') ? 'na' : t.passed ? 'pass' : 'fail'}"><div><strong>Test ${t.index}${t.hidden ? ' (hidden)' : ''}</strong>
      ${t.hidden ? '' : `<div class="small muted">Input: <code>${esc(t.input)}</code></div><div class="small muted">Expected: <code>${esc(t.expected)}</code></div>${t.passed || t.status.startsWith('Not executed') ? '' : `<div class="small">Got: <code>${esc(t.actual)}</code></div>`}`}</div>
      <span class="badge ${t.status.startsWith('Not executed') ? 'locked' : t.passed ? 'passed' : 'failed'}">${esc(t.status)}</span></div>`).join('');
    let summary = '';
    if (res.executed !== false && res.results && res.results.length) {
      const n = res.results.filter(t => t.passed).length;
      summary = `<p><strong>${n} of ${res.results.length}</strong> test cases passed${res.score !== undefined ? ` &middot; Score for this submission: <strong>${res.score}%</strong>` : ''}</p>`;
    }
    if (res.status && res.mode === 'demo') summary = `<p><strong>${esc(res.status)}</strong> &middot; Provisional score: ${res.score}%</p>`;
    out.innerHTML = `<h3>${esc(title)}</h3>${head}${summary}${tests || (res.mode === 'demo' && title === 'Run result' ? '<p class="muted small">Nothing to show: add Judge0 credentials to execute code.</p>' : '')}`;
    icons();
  }

  async function execute(kind) {
    const btn = document.getElementById(kind);
    const body = { problemId: problems[active].id, language: lang, code: code() };
    storeDraft();
    setLoading(btn, true, kind === 'run' ? 'Running' : 'Submitting');
    if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('thinking');
    try {
      const res = await api('POST', '/api/coding/' + kind, body);
      renderResults(res, kind === 'run' ? 'Run result' : 'Submission result');
      if (res.executed === true && Array.isArray(res.results) && res.results.length && window.JobSimCoaches) {
        window.JobSimCoaches.setScore(res.results.filter(test => test.passed).length / res.results.length * 100);
      } else if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('guiding');
      if (kind === 'submit') {
        problems[active].bestScore = res.bestScore; renderTabs();
        toast(res.mode === 'demo' ? 'Submission saved (demo mode: code was not executed).' : `Submission saved: ${res.score}%`, res.score === 100 ? 'success' : 'info');
        loadHistory();
      }
    } catch (e) { if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('supportive'); toast(e.message, 'error'); }
    setLoading(btn, false);
  }

  async function loadHistory() {
    const box = document.getElementById('history');
    try {
      const data = await api('GET', '/api/coding/submissions?problemId=' + problems[active].id);
      box.innerHTML = `<h3>Submission history</h3>` + (data.submissions.length ? `<div class="table-wrap"><table><thead><tr><th>When</th><th>Language</th><th>Mode</th><th>Score</th></tr></thead><tbody>${data.submissions.slice(0, 8).map(s => `<tr><td>${fmtDate(s.createdAt)}</td><td>${esc(LANG_LABEL[s.language])}</td><td>${s.mode === 'demo' ? '<span class="badge in_progress">Demo</span>' : 'Judge0'}</td><td>${s.score}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small" style="margin:0">No submissions for this problem yet.</p>');
    } catch (e) { box.innerHTML = ''; }
  }

  async function finish() {
    if (finishing) return;
    const done = problems.filter(p => p.bestScore > 0).length;
    const ok = await confirmDialog({ title: 'Finish the coding round?', message: `${done} of ${problems.length} problems have a score above zero. Unsolved problems count as zero and you cannot add submissions to this attempt afterwards.`, confirmText: 'Finish round' });
    if (!ok) return;
    finishing = true;
    const btn = document.getElementById('finish');
    setLoading(btn, true, 'Scoring');
    try {
      const res = await api('POST', '/api/coding/finish');
      sessionStorage.removeItem(STORE);
      JobSim.setInterviewMode('complete');
      location.href = 'results.html?id=' + res.resultId;
    } catch (e) { finishing = false; setLoading(btn, false); toast(e.message, 'error'); if (e.status === 409) setTimeout(() => (location.href = 'dashboard.html'), 2500); }
  }
  init();
})();
