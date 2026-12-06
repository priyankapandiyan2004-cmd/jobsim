// TEST-ONLY stand-in for Judge0. It speaks the same /submissions API but runs Python/Node locally.
// It exists only to verify the JobSim <-> Judge0 integration code and the seeded test cases. Never use it in production.
const http = require('http');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

http.createServer((req, res) => {
  let body = '';
  req.on('data', c => (body += c));
  req.on('end', () => {
    if (req.method !== 'POST' || !req.url.startsWith('/submissions')) { res.writeHead(404); return res.end('{}'); }
    const j = JSON.parse(body);
    const src = Buffer.from(j.source_code, 'base64').toString();
    const stdin = Buffer.from(j.stdin || '', 'base64').toString();
    const file = path.join(os.tmpdir(), `mock_${Date.now()}_${Math.random().toString(36).slice(2)}.${j.language_id === 71 ? 'py' : 'js'}`);
    fs.writeFileSync(file, src);
    const r = spawnSync(j.language_id === 71 ? 'python3' : 'node', [file], { input: stdin, timeout: 5000, encoding: 'utf8' });
    fs.unlinkSync(file);
    const ok = r.status === 0;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      stdout: Buffer.from(r.stdout || '').toString('base64'),
      stderr: Buffer.from(r.stderr || '').toString('base64'),
      status: ok ? { id: 3, description: 'Accepted' } : { id: 11, description: 'Runtime Error (NZEC)' }
    }));
  });
}).listen(process.env.MOCK_PORT || 2358, () => console.log('Judge0 mock listening'));
