(function () {
  const { api, esc, initShell, icons, toast, setLoading, getUser, saveSession, getToken } = JobSim;
  if (!initShell('profile')) return;
  const form = document.getElementById('profile-form');
  api('GET', '/api/auth/profile').then(({ user }) => {
    const p = user.profile || {};
    form.innerHTML = `<div class="row"><div class="field"><label for="fullName">Full name</label><input id="fullName" name="fullName" value="${esc(user.fullName)}" required></div>
      <div class="field"><label for="email">Email</label><input id="email" value="${esc(user.email)}" disabled></div></div>
      <div class="row"><div class="field"><label for="college">College name <span class="muted">(optional)</span></label><input id="college" name="college" maxlength="120" value="${esc(p.college)}"></div>
      <div class="field"><label for="course">Course</label><input id="course" name="course" maxlength="80" placeholder="e.g. MCA" value="${esc(p.course)}"></div></div>
      <div class="row"><div class="field"><label for="graduationYear">Graduation year</label><input id="graduationYear" name="graduationYear" type="number" min="1990" max="2100" value="${esc(p.graduationYear || '')}"></div>
      <div class="field"><label for="preferredRole">Preferred job role</label><input id="preferredRole" name="preferredRole" maxlength="80" placeholder="e.g. Full-stack developer" value="${esc(p.preferredRole)}"></div></div>
      <div class="field"><label for="about">About you</label><textarea id="about" name="about" maxlength="500" style="min-height:100px">${esc(p.about)}</textarea></div>
      <div class="muted small" style="margin-bottom:14px">Member since ${new Date(user.createdAt).toLocaleDateString()}</div>
      <button class="btn btn-primary" type="submit"><i data-lucide="save"></i>Save changes</button>`;
    icons();
  }).catch(e => { form.innerHTML = `<p class="field-error">${esc(e.message)}</p>`; });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    const fullName = form.fullName.value.trim();
    if (fullName.length < 2) { toast('Enter your full name.', 'error'); return; }
    setLoading(btn, true, 'Saving');
    try {
      const { user } = await api('PUT', '/api/auth/profile', { fullName, profile: { college: form.college.value, course: form.course.value, graduationYear: form.graduationYear.value, preferredRole: form.preferredRole.value, about: form.about.value } });
      saveSession(getToken(), user);
      toast('Profile saved', 'success');
    } catch (err) { toast(err.message, 'error'); }
    setLoading(btn, false);
  });
})();
