// Verifies the Judge0 integration path using reference solutions for all 10 seeded problems.
// Run with the server started using JUDGE0_API_URL pointing at a Judge0-compatible service (or tests/judge0Mock.js).
require('dotenv').config();
const mongoose = require('mongoose');
const RoundProgress = require('../models/RoundProgress');
const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
const api = async (m, p, t, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };

const ARR = 'import sys\nd=sys.stdin.read().split()\nn=int(d[0])\na=list(map(int,d[1:1+n]))\n';
const REF = {
  'Reverse a String': 'print(input()[::-1])',
  'Check Palindrome': 's=input()\nprint("Yes" if s==s[::-1] else "No")',
  'Find the Largest Number in an Array': ARR + 'print(max(a))',
  'Check Even or Odd': 'n=int(input())\nprint("Even" if n%2==0 else "Odd")',
  'Sum of Array Elements': ARR + 'print(sum(a))',
  'Factorial of a Number': 'import math\nprint(math.factorial(int(input())))',
  'Fibonacci Series': 'n=int(input())\nx,y=0,1\nout=[]\nfor _ in range(n):\n    out.append(x)\n    x,y=y,x+y\nprint(*out)',
  'Prime Number Check': 'n=int(input())\nprint("Prime" if n>1 and all(n%i for i in range(2,int(n**0.5)+1)) else "Not Prime")',
  'Count Vowels in a String': 'print(sum(c in "aeiouAEIOU" for c in input()))',
  'Find Duplicate Elements in an Array': ARR + 'd=sorted({x for x in a if a.count(x)>1})\nprint(*d) if d else print("None")'
};
const JS_REVERSE = 'const s = require("fs").readFileSync(0, "utf8").trim();\nconsole.log(s.split("").reverse().join(""));';

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  let bad = 0;
  const email = `j0${Date.now()}@test.com`;
  const reg = await api('POST', '/api/auth/register', null, { fullName: 'Judge Check', email, password: 'Passw0rd1', confirmPassword: 'Passw0rd1' });
  const token = reg.body.token;
  const admin = await api('POST', '/api/auth/login', null, { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  await api('PUT', '/api/admin/settings', admin.body.token, { assessmentSettings: { codingProblemCount: 10 } });
  await RoundProgress.updateOne({ userId: reg.body.user.id, roundNumber: 1 }, { isQualified: true, status: 'passed' }); // test shortcut only
  let r = await api('POST', '/api/rounds/2/start', token);
  console.log('mode:', r.body.executionMode);
  r = await api('GET', '/api/coding/problems', token);
  for (const p of r.body.problems) {
    const run = await api('POST', '/api/coding/run', token, { problemId: p.id, language: 'python', code: REF[p.title] });
    const sub = await api('POST', '/api/coding/submit', token, { problemId: p.id, language: 'python', code: REF[p.title] });
    const wrong = await api('POST', '/api/coding/submit', token, { problemId: p.id, language: 'python', code: 'print("wrong")' });
    const good = run.body.executed && sub.body.score === 100 && wrong.body.score === 0;
    if (!good) bad++;
    console.log(good ? 'PASS' : 'FAIL', p.title, `run ${run.body.passed}/${run.body.total} visible, submit ${sub.body.score}%, wrong-code ${wrong.body.score}%`);
    if (!good) console.log(JSON.stringify(sub.body.results && sub.body.results.filter(x => !x.passed)));
    if (p.title === 'Reverse a String') {
      const js = await api('POST', '/api/coding/submit', token, { problemId: p.id, language: 'javascript', code: JS_REVERSE });
      console.log(js.body.score === 100 ? 'PASS' : 'FAIL', 'JavaScript reverse string', js.body.score); if (js.body.score !== 100) bad++;
    }
  }
  r = await api('POST', '/api/coding/finish', token);
  console.log(r.body.passed && r.body.percentage === 100 ? 'PASS' : 'FAIL', 'finish coding round ->', r.body.percentage + '%'); if (!(r.body.passed && r.body.percentage === 100)) bad++;
  r = await api('GET', '/api/rounds', token);
  console.log(r.body.rounds[2].status === 'unlocked' ? 'PASS' : 'FAIL', 'round 3 unlocked after real-execution pass');
  await api('PUT', '/api/admin/settings', admin.body.token, { assessmentSettings: { codingProblemCount: 5 } });
  await mongoose.disconnect();
  process.exit(bad ? 1 : 0);
})();
