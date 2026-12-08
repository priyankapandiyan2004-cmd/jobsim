const { HttpError } = require('../middleware/errorHandler');

const AUDIO_TYPES = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'mp4',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav'
};
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

async function transcribe(audio, contentType) {
  if (!process.env.OPENAI_API_KEY) {
    throw new HttpError(503, 'Speech backup is not configured. Add OPENAI_API_KEY on the server or retry browser speech recognition.');
  }
  const mimeType = String(contentType || '').split(';')[0].trim().toLowerCase();
  const extension = AUDIO_TYPES[mimeType];
  if (!extension) throw new HttpError(415, 'This browser audio format is not supported. Try a current version of Chrome or Edge.');
  if (!Buffer.isBuffer(audio) || audio.length < 1) throw new HttpError(400, 'No microphone audio was received. Select Retry and try again.');
  if (audio.length > MAX_AUDIO_BYTES) throw new HttpError(413, 'That recording is too long to transcribe. Please keep answers under two minutes and try again.');

  const form = new FormData();
  form.append('file', new Blob([audio], { type: mimeType }), `answer.${extension}`);
  form.append('model', process.env.STT_MODEL || 'gpt-4o-mini-transcribe');
  form.append('language', 'en');

  let response;
  try {
    response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(45000)
    });
  } catch (error) {
    console.error('Speech transcription request failed:', error.message);
    throw new HttpError(502, 'Speech transcription is temporarily unavailable. Check the server connection, then retry your answer.');
  }

  if (!response.ok) {
    console.error(`Speech transcription provider responded with HTTP ${response.status}.`);
    throw new HttpError(502, 'Speech transcription could not process that recording. Please retry your answer.');
  }
  const result = await response.json().catch(() => null);
  if (!result || typeof result.text !== 'string') {
    throw new HttpError(502, 'Speech transcription returned no words. Please retry and speak clearly.');
  }
  return result.text.trim().slice(0, 4000);
}

module.exports = { transcribe, MAX_AUDIO_BYTES };
