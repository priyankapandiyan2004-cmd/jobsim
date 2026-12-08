const assert = require('node:assert/strict');
const { transcribe, MAX_AUDIO_BYTES } = require('../services/speechToTextService');

async function run() {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousModel = process.env.STT_MODEL;
  const originalFetch = global.fetch;
  try {
    delete process.env.OPENAI_API_KEY;
    await assert.rejects(() => transcribe(Buffer.from('audio'), 'audio/webm'), error => error.status === 503 && /OPENAI_API_KEY/.test(error.message));

    process.env.OPENAI_API_KEY = 'test-key-not-sent-to-client';
    process.env.STT_MODEL = 'gpt-4o-mini-transcribe';
    await assert.rejects(() => transcribe(Buffer.from('audio'), 'application/octet-stream'), error => error.status === 415);
    await assert.rejects(() => transcribe(Buffer.alloc(MAX_AUDIO_BYTES + 1), 'audio/webm'), error => error.status === 413);

    let requestVerified = false;
    global.fetch = async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
      assert.equal(options.headers.authorization, 'Bearer test-key-not-sent-to-client');
      assert.equal(options.body.get('model'), 'gpt-4o-mini-transcribe');
      assert.equal(options.body.get('language'), 'en');
      assert.equal(options.body.get('file').type, 'audio/webm');
      requestVerified = true;
      return new Response(JSON.stringify({ text: 'I built a project with my team.' }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    };
    assert.equal(await transcribe(Buffer.from('real captured audio bytes'), 'audio/webm;codecs=opus'), 'I built a project with my team.');
    assert.equal(requestVerified, true);

    global.fetch = async () => new Response('', { status: 503 });
    await assert.rejects(() => transcribe(Buffer.from('audio'), 'audio/webm'), error => error.status === 502 && /retry/i.test(error.message));
    console.log('Speech-to-text service tests passed.');
  } finally {
    global.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.STT_MODEL;
    else process.env.STT_MODEL = previousModel;
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
