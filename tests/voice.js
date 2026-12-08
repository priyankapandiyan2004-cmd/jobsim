const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const timeouts = [];

class FakeRecognition {
  static instances = [];
  constructor() { FakeRecognition.instances.push(this); }
  start() { setTimeout(() => this.onstart && this.onstart(), 0); }
  stop() { setTimeout(() => this.onend && this.onend(), 0); }
  abort() { this.stop(); }
}

class FakeMediaRecorder {
  static instances = [];
  static isTypeSupported() { return true; }
  constructor() {
    this.state = 'inactive';
    this.mimeType = 'audio/webm';
    this.events = {};
    FakeMediaRecorder.instances.push(this);
  }
  start() { this.state = 'recording'; }
  addEventListener(name, callback) { this.events[name] = callback; }
  stop() {
    this.state = 'inactive';
    this.ondataavailable({ data: new Blob([new Uint8Array([1, 2, 3])], { type: this.mimeType }) });
    this.events.stop();
  }
}

const voice = { name: 'Microsoft Zira Desktop', voiceURI: 'zira', lang: 'en-US' };
const window = {
  SpeechRecognition: FakeRecognition,
  MediaRecorder: FakeMediaRecorder,
  SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
  speechSynthesis: {
    getVoices: () => [voice],
    addEventListener() {},
    removeEventListener() {},
    cancel() {},
    speak(utterance) { setTimeout(() => utterance.onend && utterance.onend(), 0); }
  },
  addEventListener() {},
  setTimeout(callback, delay) {
    timeouts.push(delay);
    return setTimeout(callback, delay);
  },
  clearTimeout
};
const storage = { getItem() { return null; }, setItem() {} };
const context = {
  window,
  navigator: { mediaDevices: { getUserMedia: async () => ({}) } },
  localStorage: storage,
  sessionStorage: storage,
  Blob,
  console,
  setTimeout,
  clearTimeout
};

vm.runInNewContext(fs.readFileSync('public/js/voice.js', 'utf8'), context);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const delivered = [], errors = [];
  const conversation = window.JobSimVoice.createConversation({
    stream: {},
    transcribe: null,
    onListeningEnd: text => delivered.push(text),
    onError: message => errors.push(message)
  });
  assert.equal(conversation.listen(), true);
  await delay(15);

  const recognition = FakeRecognition.instances.at(-1);
  recognition.onresult({
    results: [{ 0: { transcript: 'I built a project with my team.' }, isFinal: true }]
  });
  await delay(15);

  assert.equal(FakeMediaRecorder.instances.at(-1).state, 'recording');
  assert.equal(timeouts.includes(4500), false, 'silence pauses must not stop microphone capture');
  assert.deepEqual(delivered, [], 'speech is not submitted until the candidate stops listening');

  conversation.stopListening(false);
  await delay(30);
  assert.deepEqual(delivered, ['I built a project with my team.']);
  assert.deepEqual(errors, []);
  conversation.stop();

  const noTranscriptErrors = [];
  const unconfigured = window.JobSimVoice.createConversation({
    stream: {},
    transcribe: null,
    onListeningEnd: () => assert.fail('an empty network-failure transcript must not be submitted'),
    onError: message => noTranscriptErrors.push(message)
  });
  assert.equal(unconfigured.listen(), true);
  await delay(15);
  FakeRecognition.instances.at(-1).onerror({ error: 'network' });
  await delay(30);
  assert.equal(noTranscriptErrors.length, 1);
  assert.match(noTranscriptErrors[0], /server transcription backup is not configured/i);
  unconfigured.stop();

  const backupAnswers = [];
  let capturedBytes = 0;
  const fallback = window.JobSimVoice.createConversation({
    stream: {},
    transcribe: async blob => {
      capturedBytes = blob.size;
      return 'I solved the issue by testing the change.';
    },
    onListeningEnd: text => backupAnswers.push(text),
    onError: message => assert.fail(message)
  });
  assert.equal(fallback.listen(), true);
  await delay(15);
  FakeRecognition.instances.at(-1).onerror({ error: 'network' });
  await delay(30);
  assert.equal(capturedBytes, 3, 'fallback must receive the recorded audio blob');
  assert.deepEqual(backupAnswers, ['I solved the issue by testing the change.']);
  fallback.stop();

  console.log('Voice capture tests passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
