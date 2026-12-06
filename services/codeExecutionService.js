// Code execution through Judge0 (sandboxed, with CPU-time and memory limits).
// Credentials live ONLY in backend environment variables.
// If Judge0 is not configured the service reports mode = 'demo' and NEVER pretends code was executed.

const LANGUAGE_IDS = { java: 62, javascript: 63, python: 71 }; // Judge0 CE ids
const MAX_CODE_LENGTH = 20000;

const isConfigured = () => Boolean(process.env.JUDGE0_API_URL && process.env.JUDGE0_API_KEY) || Boolean(process.env.JUDGE0_API_URL && process.env.JUDGE0_API_HOST === 'self-hosted');
const mode = () => (isConfigured() ? 'judge0' : 'demo');

function validateSource(language, code) {
  if (!LANGUAGE_IDS[language]) return 'Unsupported language. Choose Java, JavaScript or Python.';
  if (typeof code !== 'string' || !code.trim()) return 'Source code is empty.';
  if (code.length > MAX_CODE_LENGTH) return `Source code is too long (max ${MAX_CODE_LENGTH} characters).`;
  return null;
}

const b64 = s => Buffer.from(s || '', 'utf8').toString('base64');
const unb64 = s => (s ? Buffer.from(s, 'base64').toString('utf8') : '');

function headers() {
  const h = { 'content-type': 'application/json' };
  if (process.env.JUDGE0_API_HOST && process.env.JUDGE0_API_HOST !== 'self-hosted') {
    h['X-RapidAPI-Key'] = process.env.JUDGE0_API_KEY;      // RapidAPI-hosted Judge0
    h['X-RapidAPI-Host'] = process.env.JUDGE0_API_HOST;
  } else if (process.env.JUDGE0_API_KEY) {
    h['X-Auth-Token'] = process.env.JUDGE0_API_KEY;        // self-hosted Judge0 with auth token
  }
  return h;
}

async function runOne(language, code, stdin, expected) {
  const base = process.env.JUDGE0_API_URL.replace(/\/$/, '');
  const res = await fetch(`${base}/submissions?base64_encoded=true&wait=true`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      language_id: LANGUAGE_IDS[language],
      source_code: b64(code),
      stdin: b64(stdin),
      cpu_time_limit: 5,
      memory_limit: 128000,
      max_file_size: 1024
    }),
    signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) throw new Error(`Judge0 responded with HTTP ${res.status}`);
  const r = await res.json();
  const stdout = unb64(r.stdout).replace(/\r/g, '').trim();
  const err = unb64(r.stderr) || unb64(r.compile_output) || r.message || '';
  const statusDesc = (r.status && r.status.description) || 'Unknown';
  const accepted = Boolean(r.status) && r.status.id === 3; // 3 = Accepted (ran without error)
  const passed = accepted && stdout === String(expected).replace(/\r/g, '').trim();
  return { passed, status: passed ? 'Passed' : (accepted ? 'Wrong Answer' : statusDesc), actual: accepted ? stdout : (err || statusDesc).slice(0, 500) };
}

// testCases: [{input, expectedOutput, hidden}]
async function runTests(language, code, testCases) {
  const out = [];
  for (let i = 0; i < testCases.length; i++) {
    const t = testCases[i];
    const r = await runOne(language, code, t.input, t.expectedOutput);
    out.push({
      index: i + 1, passed: r.passed, status: r.status, hidden: Boolean(t.hidden),
      input: t.hidden ? '(hidden)' : t.input, expected: t.hidden ? '(hidden)' : t.expectedOutput,
      actual: t.hidden ? (r.passed ? '(hidden)' : r.status) : r.actual
    });
  }
  return out;
}

// Demo mode: NOTHING is executed. A very light static check is used only so the training flow can be demonstrated.
function demoCheck(language, code) {
  const stripped = code.replace(/\/\/.*|#.*|\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, '');
  const readsInput = /input\(|stdin|readline|Scanner|BufferedReader|readFileSync|argv/.test(code);
  const prints = /console\.log|System\.out|print\s*\(/.test(code);
  return readsInput && prints && stripped.length >= 60;
}

module.exports = { isConfigured, mode, validateSource, runTests, demoCheck, LANGUAGE_IDS };
