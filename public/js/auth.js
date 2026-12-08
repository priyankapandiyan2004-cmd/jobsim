/* Shared helpers loaded on every page: API client, auth guard, layout shell, toasts, dialogs, login/register forms. */
(function () {
  const TOKEN_KEY = 'jobsim_token', USER_KEY = 'jobsim_user';

  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getToken = () => localStorage.getItem(TOKEN_KEY);
  const getUser = () => { try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch (e) { return null; } };
  const saveSession = (token, user) => { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user)); };
  const clearSession = () => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); };
  const icons = () => { if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); };
  const fmtDate = d => new Date(d).toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const fmtDay = d => new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'long', year: 'numeric' });
  const STATUS = { locked: 'Locked', unlocked: 'Unlocked', in_progress: 'In progress', passed: 'Passed', failed: 'Failed' };
  const statusBadge = s => `<span class="badge ${esc(s)}">${esc(STATUS[s] || s)}</span>`;

  async function api(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    const t = getToken();
    if (t) headers.Authorization = 'Bearer ' + t;
    try {
      const mode = sessionStorage.getItem('jobsim_interview_mode');
      if (mode === 'practice' || mode === 'complete') headers['X-Interview-Mode'] = mode;
      const attemptId = sessionStorage.getItem('jobsim_practice_attempt_id');
      if (mode === 'practice' && attemptId) headers['X-Practice-Attempt'] = attemptId;
    } catch (e) { /* request remains in complete mode if session storage is unavailable */ }
    let res;
    try {
      res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch (e) {
      throw Object.assign(new Error('Cannot reach the server. Is it running?'), { status: 0 });
    }
    let data = {};
    try { data = await res.json(); } catch (e) { /* empty body */ }
    if (res.status === 401 && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/register')) {
      clearSession();
      if (!/login\.html|register\.html|index\.html|admin\.html/.test(location.pathname) && location.pathname !== '/') location.href = 'login.html?expired=1';
    }
    if (!res.ok) throw Object.assign(new Error(data.message || 'Something went wrong'), { status: res.status, data });
    return data;
  }

  function toast(message, type) {
    let box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const el = document.createElement('div');
    el.className = 'toast ' + (type || 'info');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.textContent = message;
    box.appendChild(el);
    setTimeout(() => el.remove(), type === 'error' ? 6500 : 4000);
  }

  function confirmDialog({ title, message, confirmText = 'Confirm', cancelText = 'Cancel', danger = false }) {
    return new Promise(resolve => {
      const back = document.createElement('div');
      back.className = 'modal-back';
      back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="dlg-title"><h2 id="dlg-title">${esc(title)}</h2><p class="muted">${esc(message)}</p>
        <div class="modal-actions"><button class="btn btn-outline" data-r="0">${esc(cancelText)}</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-r="1">${esc(confirmText)}</button></div></div>`;
      const done = v => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = e => { if (e.key === 'Escape') done(false); };
      back.addEventListener('click', e => { if (e.target === back) done(false); const r = e.target.closest('[data-r]'); if (r) done(r.dataset.r === '1'); });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(back);
      back.querySelector('[data-r="1"]').focus();
    });
  }

  function setLoading(btn, on, text) {
    if (!btn) return;
    if (on) { btn.dataset.html = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> ${esc(text || 'Please wait')}`; }
    else { btn.disabled = false; if (btn.dataset.html) btn.innerHTML = btn.dataset.html; icons(); }
  }

  function logout() { clearSession(); location.href = 'login.html'; }

  function setInterviewMode(mode, roundNumber, forceNew) {
    try {
      const previousMode = sessionStorage.getItem('jobsim_interview_mode');
      const previousRound = sessionStorage.getItem('jobsim_practice_round');
      if (forceNew || mode !== 'practice' || previousMode !== 'practice' || String(roundNumber) !== previousRound) {
        sessionStorage.removeItem('jobsim_practice_attempt_id');
      }
      sessionStorage.setItem('jobsim_interview_mode', mode === 'practice' ? 'practice' : 'complete');
      if (mode === 'practice' && roundNumber) sessionStorage.setItem('jobsim_practice_round', String(roundNumber));
      else sessionStorage.removeItem('jobsim_practice_round');
    } catch (e) { /* session storage is an optional resume convenience */ }
  }

  function setPracticeAttemptId(id) {
    try { if (id) sessionStorage.setItem('jobsim_practice_attempt_id', String(id)); } catch (e) { /* server still owns the attempt */ }
  }

  // Builds the sidebar + top bar around <main id="content"> and enforces login
  function initShell(active) {
    const user = getUser();
    if (!getToken() || !user) { location.href = 'login.html'; return null; }
    if (user.role === 'admin') { location.href = 'admin.html'; return null; }
    const content = document.getElementById('content');
    const links = [
      ['dashboard', 'dashboard.html', 'layout-dashboard', 'Dashboard'],
      ['aptitude', 'aptitude.html', 'brain', 'Aptitude Round'],
      ['technical', 'technical.html', 'messages-square', 'Technical Interview'],
      ['coding', 'coding.html', 'code-2', 'Programming Round'],
      ['hr', 'hr.html', 'briefcase', 'HR Interview'],
      ['history', 'history.html', 'history', 'Assessment History'],
      ['final', 'results.html?final=1', 'file-badge', 'Final Report'],
      ['profile', 'profile.html', 'user-round', 'My Profile']
    ];
    const initials = user.fullName.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    const side = document.createElement('aside');
    side.className = 'sidebar'; side.id = 'sidebar';
    side.innerHTML = `<div class="brand"><span class="brand-mark"><i data-lucide="briefcase"></i></span>JobSim</div>
      <nav class="nav" aria-label="Main">${links.map(l => `<a href="${l[1]}" class="${l[0] === active ? 'active' : ''}" ${l[0] === active ? 'aria-current="page"' : ''}><i data-lucide="${l[2]}"></i>${l[3]}</a>`).join('')}</nav>
      <div class="sidebar-foot"><div class="user-chip"><span class="avatar">${esc(initials)}</span><div><div class="name">${esc(user.fullName)}</div><div class="role">Student</div></div></div>
      <button class="btn btn-outline btn-block" id="logout-btn"><i data-lucide="log-out"></i>Log out</button></div>`;
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    const main = document.createElement('div'); main.className = 'main';
    main.innerHTML = `<header class="topbar"><button class="menu-btn" id="menu-btn" aria-label="Open menu"><i data-lucide="menu"></i></button><strong>JobSim</strong></header>`;
    document.body.prepend(main); document.body.prepend(scrim); document.body.prepend(side);
    main.appendChild(content);
    const close = () => { side.classList.remove('open'); scrim.classList.remove('show'); };
    document.getElementById('menu-btn').addEventListener('click', () => { side.classList.add('open'); scrim.classList.add('show'); });
    scrim.addEventListener('click', close);
    side.querySelectorAll('a').forEach(a => a.addEventListener('click', close));
    document.getElementById('logout-btn').addEventListener('click', async () => { if (await confirmDialog({ title: 'Log out?', message: 'You will need to log in again to continue.', confirmText: 'Log out' })) logout(); });
    icons();
    return user;
  }

  const loading = (msg) => `<div class="loading"><span class="spinner"></span>${esc(msg || 'Loading...')}</div>`;
  const emptyState = (icon, title, text, action) => `<div class="empty"><div class="ico"><i data-lucide="${icon}"></i></div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action || ''}</div>`;

  window.JobSim = { api, esc, toast, confirmDialog, setLoading, getUser, getToken, saveSession, clearSession, initShell, icons, fmtDate, fmtDay, statusBadge, loading, emptyState, logout, setInterviewMode, setPracticeAttemptId, STATUS };

  // ---------- Login / register pages ----------
  document.addEventListener('DOMContentLoaded', () => {
    icons();
    const loginForm = document.getElementById('login-form');
    const regForm = document.getElementById('register-form');
    if ((loginForm || regForm) && getToken() && getUser()) {
      const mode = new URLSearchParams(location.search).get('mode');
      location.href = getUser().role === 'admin' ? 'admin.html' : `dashboard.html${mode === 'practice' ? '?mode=practice' : ''}`;
      return;
    }
    if (new URLSearchParams(location.search).get('expired')) toast('Your session expired. Please log in again.', 'warn');

    const setErr = (form, name, msg) => { const el = form.querySelector(`[data-err="${name}"]`); if (el) el.textContent = msg || ''; };

    if (loginForm) loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = loginForm.querySelector('button[type=submit]');
      const email = loginForm.email.value.trim(), password = loginForm.password.value;
      setErr(loginForm, 'email'); setErr(loginForm, 'password');
      let bad = false;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setErr(loginForm, 'email', 'Enter a valid email address'); bad = true; }
      if (!password) { setErr(loginForm, 'password', 'Enter your password'); bad = true; }
      if (bad) return;
      setLoading(btn, true, 'Logging in');
      try {
        const data = await api('POST', '/api/auth/login', { email, password });
        if (data.user.role === 'admin') throw new Error('Administrators sign in from the admin page.');
        saveSession(data.token, data.user);
        location.href = `dashboard.html${new URLSearchParams(location.search).get('mode') === 'practice' ? '?mode=practice' : ''}`;
      } catch (err) { toast(err.message, 'error'); setLoading(btn, false); }
    });

    if (regForm) {
      regForm.addEventListener('submit', async e => {
        e.preventDefault();
        const btn = regForm.querySelector('button[type=submit]');
        const f = { fullName: regForm.fullName.value.trim(), email: regForm.email.value.trim(), password: regForm.password.value, confirmPassword: regForm.confirmPassword.value };
        ['fullName', 'email', 'password', 'confirmPassword'].forEach(n => setErr(regForm, n));
        let bad = false;
        if (f.fullName.length < 2) { setErr(regForm, 'fullName', 'Enter your full name'); bad = true; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) { setErr(regForm, 'email', 'Enter a valid email address'); bad = true; }
        if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) { setErr(regForm, 'password', 'At least 8 characters with a letter and a number'); bad = true; }
        if (f.password !== f.confirmPassword) { setErr(regForm, 'confirmPassword', 'Passwords do not match'); bad = true; }
        if (bad) return;
        setLoading(btn, true, 'Creating account');
        try {
          const data = await api('POST', '/api/auth/register', f);
          saveSession(data.token, data.user);
          location.href = `dashboard.html${new URLSearchParams(location.search).get('mode') === 'practice' ? '?mode=practice' : ''}`;
        } catch (err) {
          if (err.status === 409) setErr(regForm, 'email', err.message);
          toast(err.message, 'error'); setLoading(btn, false);
        }
      });
    }
  });
})();
