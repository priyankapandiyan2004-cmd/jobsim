(function () {
  const { api, esc, toast, confirmDialog, setLoading, icons, fmtDate, statusBadge, emptyState, saveSession, getUser, getToken, clearSession } = JobSim;
  const root = document.getElementById('admin-root');
  let tab = 'students';

  function loginView() {
    root.innerHTML = `<div class="auth-wrap"><section class="auth-side"><div class="brand" style="padding:0"><span class="brand-mark"><i data-lucide="shield-check"></i></span>JobSim Admin</div>
      <h1>Manage students, questions and pass marks.</h1><p>Administrator accounts are created by the server owner with the seed script. They cannot be created from the public sign-up page.</p></section>
      <section class="auth-main"><div class="auth-card card"><h1>Administrator sign in</h1><p class="muted">Use the account created with <code>npm run seed:admin</code>.</p>
      <form id="admin-login" novalidate><div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username"></div>
      <div class="field"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password"></div>
      <button class="btn btn-primary btn-block" type="submit">Sign in</button></form><p class="center small" style="margin:16px 0 0"><a href="login.html">Student login</a></p></div></section></div>`;
    icons();
    document.getElementById('admin-login').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, btn = f.querySelector('button');
      if (!f.email.value.trim() || !f.password.value) { toast('Enter email and password.', 'error'); return; }
      setLoading(btn, true, 'Signing in');
      try {
        const d = await api('POST', '/api/auth/login', { email: f.email.value.trim(), password: f.password.value });
        if (d.user.role !== 'admin') throw new Error('This account is not an administrator.');
        saveSession(d.token, d.user); dashboardView();
      } catch (err) { toast(err.message, 'error'); setLoading(btn, false); }
    });
  }

  function shell() {
    const u = getUser();
    root.innerHTML = `<aside class="sidebar" id="sidebar"><div class="brand"><span class="brand-mark"><i data-lucide="shield-check"></i></span>JobSim Admin</div>
      <nav class="nav">${[['students', 'users', 'Students'], ['results', 'bar-chart-3', 'Results'], ['aptitude', 'brain', 'Aptitude questions'], ['technical', 'messages-square', 'Technical questions'], ['hr', 'user-round-check', 'HR questions'], ['problems', 'code-2', 'Coding problems'], ['settings', 'settings', 'Settings']]
        .map(t => `<a href="#${t[0]}" data-tab="${t[0]}" class="${t[0] === tab ? 'active' : ''}"><i data-lucide="${t[1]}"></i>${t[2]}</a>`).join('')}</nav>
      <div class="sidebar-foot"><div class="user-chip"><span class="avatar">A</span><div><div class="name">${esc(u.fullName)}</div><div class="role">Administrator</div></div></div><button class="btn btn-outline btn-block" id="admin-logout"><i data-lucide="log-out"></i>Log out</button></div></aside>
      <div class="scrim" id="scrim"></div><div class="main"><header class="topbar"><button class="menu-btn" id="menu-btn" aria-label="Open menu"><i data-lucide="menu"></i></button><strong>JobSim Admin</strong></header><main class="page" id="panel"></main></div>`;
    icons();
    const side = document.getElementById('sidebar'), scrim = document.getElementById('scrim');
    document.getElementById('menu-btn').addEventListener('click', () => { side.classList.add('open'); scrim.classList.add('show'); });
    scrim.addEventListener('click', () => { side.classList.remove('open'); scrim.classList.remove('show'); });
    document.getElementById('admin-logout').addEventListener('click', () => { clearSession(); location.reload(); });
    root.querySelectorAll('[data-tab]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); tab = a.dataset.tab; history.replaceState(null, '', '#' + tab); shell(); render(); }));
  }

  async function dashboardView() {
    const u = getUser();
    if (!getToken() || !u || u.role !== 'admin') return loginView();
    if (location.hash) tab = location.hash.slice(1);
    shell(); render();
  }

  const panel = () => document.getElementById('panel');
  const head = (t, p, extra) => `<div class="page-head"><div><h1>${t}</h1><p>${p}</p></div>${extra || ''}</div>`;

  async function render() {
    panel().innerHTML = '<div class="loading"><span class="spinner"></span>Loading...</div>';
    try {
      if (tab === 'students') await students();
      else if (tab === 'results') await results();
      else if (tab === 'problems') await problems();
      else if (tab === 'settings') await settings();
      else await questions(tab);
      icons();
    } catch (e) {
      if (e.status === 401 || e.status === 403) { clearSession(); return loginView(); }
      panel().innerHTML = `<div class="card">${emptyState('triangle-alert', 'Something went wrong', e.message)}</div>`; icons();
    }
  }

  async function students() {
    const { students } = await api('GET', '/api/admin/students');
    panel().innerHTML = head('Registered students', `${students.length} student${students.length === 1 ? '' : 's'} registered`) + `<div class="card">${students.length ? `<div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>College</th><th>R1</th><th>R2</th><th>R3</th><th>R4</th><th>Completed</th><th>Overall</th><th>Joined</th></tr></thead><tbody>
      ${students.map(s => `<tr><td>${esc(s.fullName)}</td><td>${esc(s.email)}</td><td>${esc(s.college || '-')}</td>${s.rounds.map(r => `<td title="${esc(r.status)}, ${r.attempts} attempt(s)">${r.attempts ? r.best + '%' : '-'} ${r.qualified ? '<span class="badge passed">&#10003;</span>' : ''}</td>`).join('')}<td>${s.completed}/4</td><td>${s.overall !== null ? s.overall + '%' : '-'}</td><td>${fmtDate(s.createdAt)}</td></tr>`).join('')}</tbody></table></div>` : emptyState('users', 'No students yet', 'Students appear here after they register.')}</div>`;
  }

  async function results() {
    const d = await api('GET', '/api/admin/results');
    panel().innerHTML = head('Round-wise results', `${d.finalReportsGenerated} final report${d.finalReportsGenerated === 1 ? '' : 's'} generated. Showing the latest ${d.results.length} attempts.`) + `<div class="card">${d.results.length ? `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Email</th><th>Round</th><th>Score</th><th>Result</th><th>Date</th></tr></thead><tbody>
      ${d.results.map(r => `<tr><td>${esc(r.student)}</td><td>${esc(r.email)}</td><td>${esc(r.roundName)}</td><td>${r.percentage}%</td><td>${statusBadge(r.passed ? 'passed' : 'failed')}</td><td>${fmtDate(r.completedAt)}</td></tr>`).join('')}</tbody></table></div>` : emptyState('bar-chart-3', 'No results yet', 'Results appear once students submit rounds.')}</div>`;
  }

  // ----- question manager (aptitude / technical / hr) -----
  async function questions(type) {
    const { questions } = await api('GET', '/api/admin/questions?roundType=' + type);
    const names = { aptitude: 'Aptitude questions', technical: 'Technical interview questions', hr: 'HR interview questions' };
    panel().innerHTML = head(names[type], `${questions.length} questions`, '<button class="btn btn-primary" id="add-q"><i data-lucide="plus"></i>Add question</button>') + `<div class="card"><div class="table-wrap"><table><thead><tr><th>Category</th><th>Question</th>${type === 'aptitude' ? '<th>Correct</th>' : '<th>Rubric keywords</th>'}<th></th></tr></thead><tbody>
      ${questions.map(q => `<tr><td>${esc(q.category)}</td><td class="wrap">${esc(q.question.length > 130 ? q.question.slice(0, 130) + '...' : q.question)}</td><td class="wrap">${type === 'aptitude' ? esc('ABCD'[q.correctAnswer]) : esc((q.keywords || []).join(', '))}</td>
      <td><button class="btn btn-outline btn-sm" data-edit="${q._id}">Edit</button> <button class="btn btn-ghost btn-sm" data-del="${q._id}">Delete</button></td></tr>`).join('')}</tbody></table></div></div>`;
    const byId = Object.fromEntries(questions.map(q => [q._id, q]));
    document.getElementById('add-q').addEventListener('click', () => questionForm(type));
    panel().querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => questionForm(type, byId[b.dataset.edit])));
    panel().querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'Delete this question?', message: 'Past results keep their saved copy of the question.', confirmText: 'Delete', danger: true })) return;
      try { await api('DELETE', '/api/admin/questions/' + b.dataset.del); toast('Question deleted', 'success'); render(); } catch (e) { toast(e.message, 'error'); }
    }));
  }

  function modalForm(title, html, onSubmit) {
    const back = document.createElement('div'); back.className = 'modal-back';
    back.innerHTML = `<div class="modal" style="width:min(640px,100%);max-height:92vh;overflow:auto"><h2>${title}</h2><form novalidate>${html}<div class="modal-actions"><button type="button" class="btn btn-outline" data-x>Cancel</button><button type="submit" class="btn btn-primary">Save</button></div></form></div>`;
    document.body.appendChild(back);
    const close = () => back.remove();
    back.querySelector('[data-x]').addEventListener('click', close);
    back.addEventListener('click', e => { if (e.target === back) close(); });
    back.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = e.target.querySelector('[type=submit]');
      setLoading(btn, true, 'Saving');
      try { await onSubmit(e.target); close(); render(); } catch (err) { toast(err.message, 'error'); setLoading(btn, false); }
    });
  }

  function questionForm(type, q) {
    const apt = type === 'aptitude';
    const opts = (q && q.options) || ['', '', '', ''];
    modalForm(q ? 'Edit question' : 'Add question', `
      <div class="field"><label>Category</label><input name="category" value="${esc(q ? q.category : '')}" placeholder="${apt ? 'Quantitative Aptitude, Logical Reasoning or Verbal Ability' : 'e.g. SQL'}"></div>
      <div class="field"><label>Question</label><textarea name="question" style="min-height:90px">${esc(q ? q.question : '')}</textarea></div>
      ${apt ? `${[0, 1, 2, 3].map(i => `<div class="field"><label>Option ${'ABCD'[i]}</label><input name="o${i}" value="${esc(opts[i])}"></div>`).join('')}
        <div class="field"><label>Correct option</label><select name="correct">${[0, 1, 2, 3].map(i => `<option value="${i}" ${q && q.correctAnswer === i ? 'selected' : ''}>${'ABCD'[i]}</option>`).join('')}</select></div>
        <div class="field"><label>Explanation (shown after submission)</label><input name="explanation" value="${esc(q ? q.explanation : '')}"></div>`
        : `<div class="field"><label>Rubric keywords (comma separated, at least 2)</label><input name="keywords" value="${esc(q ? (q.keywords || []).join(', ') : '')}"><div class="hint">A good answer is expected to mention these terms.</div></div>`}`,
      async f => {
        const body = { roundType: type, category: f.category.value, question: f.question.value };
        if (apt) { body.options = [0, 1, 2, 3].map(i => f['o' + i].value); body.correctAnswer = Number(f.correct.value); body.explanation = f.explanation.value; } else body.keywords = f.keywords.value;
        await api(q ? 'PUT' : 'POST', '/api/admin/questions' + (q ? '/' + q._id : ''), body);
        toast('Question saved', 'success');
      });
  }

  // ----- coding problems -----
  async function problems() {
    const { problems } = await api('GET', '/api/admin/problems');
    panel().innerHTML = head('Coding problems', `${problems.length} problems`, '<button class="btn btn-primary" id="add-p"><i data-lucide="plus"></i>Add problem</button>') + `<div class="card"><div class="table-wrap"><table><thead><tr><th>Title</th><th>Difficulty</th><th>Test cases</th><th></th></tr></thead><tbody>
      ${problems.map(p => `<tr><td>${esc(p.title)}</td><td>${esc(p.difficulty)}</td><td>${p.testCases.length}</td><td><button class="btn btn-outline btn-sm" data-edit="${p._id}">Edit</button> <button class="btn btn-ghost btn-sm" data-del="${p._id}">Delete</button></td></tr>`).join('')}</tbody></table></div></div>`;
    const byId = Object.fromEntries(problems.map(p => [p._id, p]));
    document.getElementById('add-p').addEventListener('click', () => problemForm());
    panel().querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => problemForm(byId[b.dataset.edit])));
    panel().querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'Delete this problem?', message: 'Students will no longer receive it.', confirmText: 'Delete', danger: true })) return;
      try { await api('DELETE', '/api/admin/problems/' + b.dataset.del); toast('Problem deleted', 'success'); render(); } catch (e) { toast(e.message, 'error'); }
    }));
  }

  function problemForm(p) {
    // Test cases are edited as text: blocks separated by a line with ---, each block "input" then a line "=>" then expected output. Prefix a block with [hidden] to hide it.
    const tcText = p ? p.testCases.map(t => `${t.hidden ? '[hidden]\n' : ''}${t.input}\n=>\n${t.expectedOutput}`).join('\n---\n') : '';
    modalForm(p ? 'Edit problem' : 'Add problem', `
      <div class="field"><label>Title</label><input name="title" value="${esc(p ? p.title : '')}"></div>
      <div class="field"><label>Description</label><textarea name="description" style="min-height:80px">${esc(p ? p.description : '')}</textarea></div>
      <div class="row"><div class="field"><label>Input description</label><input name="inputDescription" value="${esc(p ? p.inputDescription : '')}"></div><div class="field"><label>Output description</label><input name="outputDescription" value="${esc(p ? p.outputDescription : '')}"></div></div>
      <div class="row"><div class="field"><label>Sample input</label><textarea name="sampleInput" style="min-height:60px">${esc(p ? p.sampleInput : '')}</textarea></div><div class="field"><label>Sample output</label><textarea name="sampleOutput" style="min-height:60px">${esc(p ? p.sampleOutput : '')}</textarea></div></div>
      <div class="field"><label>Difficulty</label><select name="difficulty">${['easy', 'medium', 'hard'].map(d => `<option ${p && p.difficulty === d ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
      <div class="field"><label>Test cases</label><textarea name="tests" style="min-height:160px;font-family:var(--mono)">${esc(tcText)}</textarea>
        <div class="hint">Format per test: input lines, then a line containing <code>=&gt;</code>, then the expected output. Separate tests with a line of <code>---</code>. Start a block with <code>[hidden]</code> to hide it from students.</div></div>`,
      async f => {
        const testCases = f.tests.value.split(/\n---\n/).map(b => b.trim() ? b : null).filter(Boolean).map(b => {
          let hidden = false; if (b.startsWith('[hidden]')) { hidden = true; b = b.replace(/^\[hidden\]\n?/, ''); }
          const i = b.indexOf('\n=>\n'); if (i < 0) throw new Error('Each test case needs a line containing =>');
          return { input: b.slice(0, i), expectedOutput: b.slice(i + 4).trim(), hidden };
        });
        const body = { title: f.title.value, description: f.description.value, inputDescription: f.inputDescription.value, outputDescription: f.outputDescription.value, sampleInput: f.sampleInput.value, sampleOutput: f.sampleOutput.value, difficulty: f.difficulty.value, testCases };
        await api(p ? 'PUT' : 'POST', '/api/admin/problems' + (p ? '/' + p._id : ''), body);
        toast('Problem saved', 'success');
      });
  }

  async function settings() {
    const { settings: s } = await api('GET', '/api/admin/settings');
    const a = s.assessmentSettings;
    panel().innerHTML = head('Platform settings', 'Changes apply to attempts submitted after you save.') + `<form class="card" id="settings-form" style="max-width:560px" novalidate>
      <div class="field"><label for="pm">Passing percentage (all rounds)</label><input id="pm" name="passingPercentage" type="number" min="1" max="100" value="${s.passingPercentage}"><div class="hint">Default is 60.</div></div>
      <div class="field"><label for="am">Aptitude time limit (minutes)</label><input id="am" name="aptitudeMinutes" type="number" min="1" max="180" value="${a.aptitudeMinutes}"></div>
      <div class="field"><label for="aq">Aptitude questions per attempt</label><input id="aq" name="aptitudeQuestionCount" type="number" min="5" max="100" value="${a.aptitudeQuestionCount}"></div>
      <div class="field"><label for="cp">Coding problems per attempt</label><input id="cp" name="codingProblemCount" type="number" min="1" max="10" value="${a.codingProblemCount}"></div>
      <button class="btn btn-primary" type="submit"><i data-lucide="save"></i>Save settings</button></form>`;
    document.getElementById('settings-form').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target, btn = f.querySelector('button');
      setLoading(btn, true, 'Saving');
      try {
        await api('PUT', '/api/admin/settings', { passingPercentage: f.passingPercentage.value, assessmentSettings: { aptitudeMinutes: f.aptitudeMinutes.value, aptitudeQuestionCount: f.aptitudeQuestionCount.value, codingProblemCount: f.codingProblemCount.value } });
        toast('Settings saved', 'success');
      } catch (err) { toast(err.message, 'error'); }
      setLoading(btn, false);
    });
  }

  document.addEventListener('DOMContentLoaded', dashboardView);
})();
