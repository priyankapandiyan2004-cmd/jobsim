window.VirtualInterview = function (cfg) {
  const { api, esc, initShell, icons, toast, confirmDialog, setLoading } = JobSim;
  if (!initShell(cfg.nav)) return;

  const stage = document.getElementById('stage');
  const params = new URLSearchParams(location.search);
  const practice = params.get('mode') === 'practice';
  const storeKey = `jobsim_${cfg.key}_${practice ? 'practice' : 'complete'}_answers`;
  let questions = [], answers = {}, current = 0, role = '', passMark = 0, conversationHistory = [];
  let stream = null, conversation = null, timer = null, startedAt = 0;
  let audioContext = null, audioAnalyser = null, audioMeterFrame = null, audioMeterError = '';
  let speakerEnabled = true, cameraDisabled = false, microphoneMuted = false, textOnlyMode = false;
  let isListening = false, processing = false, submitting = false, followUpMode = false;
  let reviewTimer = null, pendingRecognizedAnswer = '';
  let activePrompt = '', pendingAnswer = '', followUpQuestions = [], aiConfigured = false, speechToTextConfigured = false, capabilityError = '', responseSticker = '';
  const stickerLabels = {
    hi: 'Maya greeting you',
    listening: 'Maya listening',
    thinking: 'Maya thinking',
    processing: 'Maya processing your answer',
    speaking: 'Maya speaking',
    'well-done': 'Maya celebrating',
    'great-answer': 'Maya praising your answer',
    'next-question': 'Maya moving to the next question',
    'thank-you': 'Maya thanking you',
    oops: 'Maya asking you to retry'
  };

  JobSim.setInterviewMode(practice ? 'practice' : 'complete', practice ? cfg.round : undefined, params.get('new') === '1');
  if (params.has('new')) {
    params.delete('new');
    history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params.toString() : ''));
  }

  async function transcribeAudio(blob) {
    const headers = {
      Authorization: `Bearer ${JobSim.getToken()}`,
      'Content-Type': blob.type || 'audio/webm'
    };
    try {
      const mode = sessionStorage.getItem('jobsim_interview_mode');
      if (mode === 'practice' || mode === 'complete') headers['X-Interview-Mode'] = mode;
      const attemptId = sessionStorage.getItem('jobsim_practice_attempt_id');
      if (mode === 'practice' && attemptId) headers['X-Practice-Attempt'] = attemptId;
    } catch (error) {
      // The authenticated request remains valid in complete mode if session storage is disabled.
    }
    const response = await fetch('/api/hr/transcribe', { method: 'POST', headers, body: blob });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || 'Speech transcription is unavailable. Please retry your answer.');
    return result.text;
  }

  function supportMessage(textOnly = false) {
    if (textOnly) return [];
    const support = JobSimVoice.conversationSupport();
    const missing = [];
    if (!window.isSecureContext) missing.push('Use HTTPS or localhost so the browser can grant camera and microphone access.');
    if (!support.media) missing.push('This browser does not provide camera and microphone capture.');
    if (!support.recognition && !(speechToTextConfigured && support.recording)) missing.push('Speech recognition is not available in this browser. Use a current version of Chrome or Edge, or configure the server transcription fallback.');
    if (speechToTextConfigured && !support.recording) missing.push('This browser cannot record microphone audio for the transcription fallback. Use a current version of Chrome or Edge.');
    if (!support.speech) missing.push('Browser text-to-speech is not supported.');
    return missing;
  }

  async function init() {
    try {
      const [roundData, capabilityResult] = await Promise.all([
        RoundIntro.status(cfg.round),
        api('GET', '/api/hr/capabilities').then(data => ({ data })).catch(error => ({ error }))
      ]);
      const capabilities = capabilityResult.data;
      const { round } = roundData;
      passMark = roundData.passMark;
      if (capabilityResult.error) capabilityError = capabilityResult.error.message;
      else {
        aiConfigured = capabilities.aiConfigured;
        speechToTextConfigured = capabilities.speechToTextConfigured === true;
      }
      stage.innerHTML = RoundIntro.introHtml({
        roundNumber: cfg.round,
        title: cfg.title,
        intro: cfg.intro,
        round,
        passMark,
        facts: cfg.facts(passMark),
        rules: cfg.rules,
        startLabel: 'Start video interview'
      });
      const card = stage.querySelector('.card');
      card.insertAdjacentHTML('afterbegin', `<div class="callout info virtual-privacy">Your camera preview stays in this browser. Recognized answer text is sent to JobSim for scoring. If browser recognition loses its network connection and server speech backup is configured, recorded microphone audio is sent securely from the server to the transcription provider.</div>`);
      if (capabilityError) {
        card.insertAdjacentHTML('afterbegin', `<div class="callout warn virtual-ai-notice"><strong>AI capability status unavailable.</strong> ${esc(capabilityError)} Prepared questions and rubric scoring remain available; restart the server if this persists to enable the latest AI interview features.</div>`);
      } else if (!aiConfigured) {
        card.insertAdjacentHTML('afterbegin', `<div class="callout info virtual-ai-notice"><strong>Transparent rubric mode.</strong> Maya will still evaluate each answer and offer relevant follow-ups. Optional AI-generated responses are not configured.</div>`);
      }
      const actions = card.querySelector('.round-intro-actions');
      if (actions) actions.insertAdjacentHTML('afterbegin', '<button type="button" class="btn btn-outline" id="begin-text-btn">Start text interview</button>');
      const missing = supportMessage();
      if (missing.length) {
        card.insertAdjacentHTML('afterbegin', `<div class="callout bad" role="alert"><strong>Voice interview unavailable.</strong> ${missing.map(esc).join(' ')}</div>`);
        document.getElementById('begin-btn').disabled = true;
      }
      const roleSelect = document.getElementById('interview-role');
      const user = JobSim.getUser();
      const preferred = user && user.profile && user.profile.preferredRole;
      if (roleSelect && cfg.roleOptions.includes(preferred)) roleSelect.value = preferred;
      icons();
      document.getElementById('begin-btn').addEventListener('click', () => begin(false));
      document.getElementById('begin-text-btn')?.addEventListener('click', () => begin(true));
    } catch (error) {
      stage.innerHTML = `<div class="card">${JobSim.emptyState('triangle-alert', 'Could not load the video interview', error.message, '<a class="btn btn-primary" href="dashboard.html">Back to dashboard</a>')}</div>`;
      icons();
    }
  }

  function mediaError(error) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return 'Camera or microphone permission was denied. Allow both permissions in your browser and try again.';
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') return 'No camera or microphone was found. Connect a camera and microphone, then try again.';
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') return 'The camera or microphone is already in use by another app. Close it and try again.';
    return 'Could not start your camera or microphone. Check browser permissions and device availability, then try again.';
  }

  async function begin(useTextOnly = false) {
    const button = document.getElementById(useTextOnly ? 'begin-text-btn' : 'begin-btn');
    setLoading(button, true, useTextOnly ? 'Starting text interview' : 'Requesting camera and microphone');
    try {
      const missing = supportMessage(useTextOnly);
      if (missing.length) throw new Error(missing.join(' '));
      textOnlyMode = useTextOnly;
      cameraDisabled = useTextOnly;
      microphoneMuted = useTextOnly;
      if (useTextOnly) {
        speakerEnabled = false;
      } else {
        prepareAudioMeter();
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'user' }
        });
        if (!await JobSimVoice.ensureFemaleVoice()) {
          throw new Error('No identifiable English female voice is available. Add an English female voice in your device settings and reload; JobSim will not switch to a male voice.');
        }
      }
      const selectedRole = document.getElementById('interview-role')?.value;
      const started = await api('POST', `/api/rounds/${cfg.round}/start`, selectedRole ? { role: selectedRole } : undefined);
      if (practice) JobSim.setPracticeAttemptId(started.practiceAttemptId);
      role = started.role || selectedRole || '';
      const data = await api('GET', '/api/hr/questions');
      questions = data.questions;
      role = data.role || role;
      answers = data.savedAnswers || {};
      followUpQuestions = [];
      const saved = JSON.parse(sessionStorage.getItem(storeKey) || 'null');
      if (!Object.keys(answers).length && saved && saved.sig === questions.map(question => question.id).join(',')) answers = saved.answers || {};
      conversationHistory = questions.filter(question => (answers[question.id] || '').trim())
        .map(question => ({ question: question.question, answer: answers[question.id].slice(0, 1000) })).slice(-8);
      current = questions.findIndex(question => !(answers[question.id] || '').trim());
      document.body.classList.add('virtual-interview-active');
      renderCall();
    } catch (error) {
      releaseMedia();
      setLoading(button, false);
      const message = error.name === 'NotAllowedError' || error.name === 'SecurityError' || error.name === 'NotFoundError' || error.name === 'NotReadableError'
        ? mediaError(error)
        : error.message;
      const card = stage.querySelector('.card');
      if (card) card.insertAdjacentHTML('afterbegin', `<div class="callout bad" role="alert">${esc(message)}</div>`);
      toast(message, 'error');
    }
  }

  function renderCall() {
    const answeredCount = questions.filter(question => (answers[question.id] || '').trim()).length;
    stage.innerHTML = `
      <section class="virtual-interview" aria-label="Virtual HR interview">
        <header class="virtual-call-header">
          <div><span class="virtual-call-eyebrow">JOBSIM · MAYA HR INTERVIEW</span><h1>${esc(cfg.title)}</h1><p>${esc(role)}${role ? ' · ' : ''}${answeredCount} of ${questions.length} answered</p></div>
          <div class="virtual-call-meta"><span class="virtual-connection"><i class="virtual-connection-dot"></i><span id="virtual-connection-text">${aiConfigured ? 'AI feedback available' : capabilityError ? 'AI status unknown' : 'Transparent rubric feedback'}</span></span><span class="virtual-connection"><i class="virtual-connection-dot"></i><span id="virtual-media-status-text">${textOnlyMode ? 'Text interview · camera/mic off' : 'Camera on · mic on'}</span></span><span class="virtual-clock" id="virtual-clock">00:00</span></div>
        </header>
        <div class="virtual-stage-grid">
          <section class="virtual-stage" data-state="greeting" aria-label="AI interviewer video">
            <div class="virtual-office" aria-hidden="true"><div class="office-window"></div><div class="office-plant"></div><div class="office-shelf"></div></div>
            <img class="ai-interviewer-image" src="media/ai-interviewer.png" alt="Maya, your professional AI interviewer">
            <svg class="ai-face-motion" viewBox="0 0 1536 1024" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
              <path class="ai-eye-blink ai-eye-left" d="M711 255 Q742 232 772 255 Q742 271 711 255Z"/>
              <path class="ai-eye-blink ai-eye-right" d="M794 236 Q826 214 858 236 Q826 252 794 236Z"/>
              <ellipse class="ai-mouth-motion" cx="813" cy="354" rx="16" ry="8"/>
              <path class="ai-hand-trail" d="M1170 520q62-70 124-48m-118 64q48-40 96-28" fill="none"/>
            </svg>
            <div class="virtual-interviewer-label"><span class="virtual-speaking-dot"></span><span id="virtual-speaker-label">Maya · AI interviewer</span></div>
            <div class="virtual-waveform" aria-label="Live microphone level" role="img"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
            <div class="virtual-thinking" aria-hidden="true"><i></i><i></i><i></i></div>
            <div class="candidate-preview" id="candidate-preview">
              <video id="candidate-camera" autoplay muted playsinline aria-label="Your live camera preview"></video>
              <div class="candidate-camera-off" id="candidate-camera-off" hidden><i data-lucide="video-off"></i><span>Camera off</span></div>
              <span class="candidate-name">You</span>
            </div>
          </section>
          <div class="virtual-live-status"><span class="virtual-state-pill" id="virtual-state-pill">READY</span><p id="virtual-status" role="status" aria-live="polite">Starting your interview. Maya will speak each question aloud.</p></div>
          <div class="virtual-prompt-row">
            <section class="virtual-current-question" aria-live="polite">
              <strong id="virtual-question-heading">Current question</strong>
              <p id="virtual-question"></p>
            </section>
            <img class="virtual-state-sticker" id="maya-state-sticker" src="media/maya-stickers/hi.png" alt="Maya greeting you" data-sticker="hi">
          </div>
          <div class="virtual-transcript" aria-live="polite"><strong>Live transcript</strong><p id="candidate-transcript">Your speech transcript appears here while you answer.</p></div>
          <section class="virtual-answer-feedback" id="answer-feedback" aria-live="polite" hidden>
            <div class="virtual-feedback-heading"><strong>Maya’s answer review</strong><span id="answer-source" class="badge purple"></span></div>
            <div class="virtual-feedback-score"><span id="answer-score">—</span><span>/ 10</span></div>
            <p><strong>Evaluation breakdown</strong><span id="answer-breakdown"></span></p>
            <p><strong>What went well</strong><span id="answer-strengths"></span></p>
            <p><strong>What to improve</strong><span id="answer-improvements"></span></p>
            <p class="virtual-feedback-note">Confidence is assessed from the answer text; vocal tone and facial expressions are not scored.</p>
          </section>
          <div class="virtual-text-entry">
            <label for="candidate-text-answer">Prefer typing? Write your answer here</label>
            <textarea id="candidate-text-answer" rows="3" maxlength="4000" placeholder="Type your answer, then choose Submit written answer."></textarea>
            <button type="button" class="btn btn-primary btn-sm" data-call="submit-text"><i data-lucide="send"></i>Submit written answer</button>
          </div>
        </div>
        <footer class="virtual-controls" aria-label="Interview controls">
          <div class="virtual-control-group">
            <button type="button" class="virtual-control virtual-mic-control" data-call="mic" aria-pressed="false" ${textOnlyMode ? 'hidden' : ''}><i data-lucide="mic"></i><span>Start listening</span></button>
            <button type="button" class="virtual-control" data-call="camera" aria-pressed="true" ${textOnlyMode ? 'hidden' : ''}><i data-lucide="video"></i><span>Camera on</span></button>
            <button type="button" class="virtual-control" data-call="speaker" aria-pressed="true"><i data-lucide="volume-2"></i><span>AI voice on</span></button>
            <button type="button" class="virtual-control" data-call="repeat"><i data-lucide="repeat-2"></i><span>Repeat</span></button>
            <button type="button" class="virtual-control" data-call="skip"><i data-lucide="skip-forward"></i><span>Skip question</span></button>
            <button type="button" class="virtual-control" data-call="retry" disabled><i data-lucide="mic-2"></i><span>Retry answer</span></button>
            <button type="button" class="virtual-control" data-call="use-answer" hidden disabled><i data-lucide="check"></i><span>Use transcript</span></button>
            <button type="button" class="virtual-control virtual-finish-answer" data-call="done" disabled><i data-lucide="check"></i><span>Finish speaking</span></button>
          </div>
          <button type="button" class="virtual-end-call" data-call="end"><i data-lucide="phone-off"></i><span>End interview</span></button>
        </footer>
            ${aiConfigured ? '' : capabilityError ? '<p class="virtual-ai-footnote">AI service status could not be confirmed. Maya will continue with the transparent answer rubric.</p>' : '<p class="virtual-ai-footnote">Maya uses transparent, answer-specific rubric feedback and follow-ups when the optional AI service is unavailable.</p>'}
            ${speechToTextConfigured ? '<p class="virtual-ai-footnote">Speech backup is ready. If browser speech recognition loses its network connection, JobSim will transcribe the captured microphone audio securely on the server.</p>' : '<p class="virtual-ai-footnote">Browser speech recognition is used first. A server-side speech backup can be configured by the administrator.</p>'}
        <p class="virtual-privacy-note">Camera preview stays in this browser. Recognized answer text is sent to JobSim; audio is sent to the transcription provider only when browser recognition needs the configured backup.</p>
        <div class="progress virtual-interview-progress" role="progressbar" aria-label="Interview progress" aria-valuenow="${answeredCount}" aria-valuemin="0" aria-valuemax="${questions.length}"><span style="width:${Math.round(answeredCount / questions.length * 100)}%"></span></div>
      </section>`;

    icons();
    setTextEntryDisabled(true);
    if (audioMeterError) showAudioMeterError();
    const video = document.getElementById('candidate-camera');
    video.srcObject = stream;
    if (stream) video.play().catch(error => toast(`Could not display camera preview: ${error.message}`, 'warn'));
    else {
      video.hidden = true;
      document.getElementById('candidate-camera-off').hidden = false;
      document.getElementById('candidate-preview').classList.add('camera-disabled');
    }
    conversation = JobSimVoice.createConversation({
      stream,
      transcribe: speechToTextConfigured ? transcribeAudio : null,
      onState: state => updateCallState(state),
      onListeningStart: () => {
        const transcript = document.getElementById('candidate-transcript');
        if (transcript) transcript.textContent = 'Listening for your answer...';
      },
      onTranscript: (finalText, interimText) => {
        if (!isListening) return;
        const transcript = document.getElementById('candidate-transcript');
        if (transcript) transcript.textContent = [finalText, interimText].filter(Boolean).join(' ') || 'Listening...';
      },
      onListeningEnd: text => {
        isListening = false;
        document.querySelector('[data-call="done"]').disabled = true;
        if (text) reviewAnswer(text);
        else {
          setCallState('error', 'I did not catch that answer. Check your microphone and connection, then select Retry answer.');
          document.querySelector('[data-call="retry"]').disabled = false;
          document.querySelector('[data-call="repeat"]').focus({ preventScroll: true });
        }
      },
      onError: message => {
        const transcript = document.getElementById('candidate-transcript');
        const textField = document.getElementById('candidate-text-answer');
        const transcriptText = transcript && transcript.textContent.trim();
        if (textField && !textField.value.trim() && transcriptText
          && !/^(your speech transcript appears here|listening(?: for your answer)?\.{0,3})$/i.test(transcriptText)) {
          textField.value = transcriptText;
        }
        setTextEntryDisabled(false);
        setCallState('error', message);
        document.querySelector('[data-call="retry"]').disabled = false;
      }
    });
    conversation.setSpeaker(speakerEnabled);
    startedAt = Date.now();
    timer = setInterval(updateClock, 1000);
    stage.addEventListener('click', handleControls);
    stage.addEventListener('focusin', event => {
      if (event.target.id === 'candidate-text-answer' && isListening && conversation) {
        isListening = false;
        conversation.stopListening(true);
        setCallState('idle', 'Text answer mode is ready. Maya will listen again after her next question.');
      }
    });
    const voiceButton = stage.querySelector('[data-call="speaker"]');
    if (voiceButton) {
      voiceButton.setAttribute('aria-pressed', String(speakerEnabled));
      voiceButton.querySelector('span').textContent = speakerEnabled ? 'AI voice on' : 'AI voice off';
    }
    if (!aiConfigured && !capabilityError) {
      const note = document.getElementById('virtual-connection-text');
      note.textContent = 'Transparent rubric feedback';
    }
    if (audioMeterError) setStatus(`${audioMeterError} Speech recognition remains available.`);
    if (current < 0) setCallState('idle', 'All prepared questions have saved answers. End the interview to submit them for scoring.');
    else {
      setCallState('greeting', 'Maya is introducing the interview.');
      speakMaya(`Hello, I'm Maya, your interviewer. Thank you for joining me today. We'll talk about your experience and the ${role} role. Let's get started.`, askCurrentQuestion);
    }
    if (window.JobSimCoaches) window.JobSimCoaches.setContext('Maya is conducting your voice interview. Speak naturally; your camera stays in this browser.');
  }

  function setStatus(message) {
    const status = document.getElementById('virtual-status');
    if (status) status.textContent = message;
  }

  function setVirtualSticker(name) {
    const sticker = document.getElementById('maya-state-sticker');
    if (!sticker || !stickerLabels[name] || sticker.dataset.sticker === name) return;
    sticker.src = `media/maya-stickers/${name}.png`;
    sticker.alt = stickerLabels[name];
    sticker.dataset.sticker = name;
    sticker.classList.remove('is-changing');
    void sticker.offsetWidth;
    sticker.classList.add('is-changing');
    sticker.onanimationend = () => sticker.classList.remove('is-changing');
  }

  function setCurrentPrompt(prompt, followUp = false) {
    activePrompt = prompt;
    const heading = document.getElementById('virtual-question-heading');
    const question = document.getElementById('virtual-question');
    if (heading) heading.textContent = followUp ? 'Follow-up question' : 'Current question';
    if (question) question.textContent = prompt;
    setVirtualSticker(followUp ? 'thinking' : 'next-question');
  }

  function updateMediaStatus() {
    const status = document.getElementById('virtual-media-status-text');
    if (status) status.textContent = textOnlyMode
      ? 'Text interview · camera/mic off'
      : `Camera ${cameraDisabled ? 'off' : 'on'} · mic ${microphoneMuted ? 'muted' : 'on'}`;
  }

  function updateAIStatus(source) {
    const status = document.getElementById('virtual-connection-text');
    if (status) status.textContent = source === 'ai' ? 'AI-generated feedback' : 'Transparent rubric feedback';
  }

  function setCallState(state, message) {
    const panel = document.querySelector('.virtual-stage');
    const pill = document.getElementById('virtual-state-pill');
    if (!panel || !pill) return;
    panel.dataset.state = state === 'processing' ? 'thinking' : state;
    pill.textContent = { greeting: 'WELCOME', speaking: 'MAYA IS SPEAKING', listening: 'LISTENING', review: 'TRANSCRIPT REVIEW', thinking: 'PROCESSING', processing: 'PROCESSING', follow_up: 'FOLLOW-UP', next_question: 'NEXT QUESTION', error: 'CHECK CONNECTION', completed: 'COMPLETED', farewell: 'GOODBYE', idle: 'READY' }[state] || 'READY';
    if (message) setStatus(message);
    document.querySelector('[data-call="done"]').disabled = state !== 'listening';
    const micButton = document.querySelector('[data-call="mic"]');
    if (micButton) {
      const listening = state === 'listening';
      const busy = ['speaking', 'processing', 'review', 'follow_up', 'next_question', 'completed', 'farewell'].includes(state);
      micButton.setAttribute('aria-pressed', String(listening));
      micButton.querySelector('span').textContent = listening ? 'Stop listening' : 'Start listening';
      micButton.disabled = textOnlyMode || busy;
      const icon = micButton.querySelector('[data-lucide]');
      if (icon) {
        icon.setAttribute('data-lucide', listening ? 'mic-off' : 'mic');
        icons();
      }
    }
    const stickerForState = state === 'speaking' && responseSticker ? responseSticker : {
      greeting: 'hi',
      listening: 'listening',
      thinking: 'thinking',
      processing: 'processing',
      speaking: 'speaking',
      error: 'oops',
      completed: 'well-done',
      farewell: 'thank-you',
      next_question: 'next-question',
      follow_up: 'thinking'
    }[state];
    if (stickerForState) setVirtualSticker(stickerForState);
    if (window.JobSimCoaches && state === 'processing') window.JobSimCoaches.setAnimationState('thinking');
    if (window.JobSimCoaches && state === 'error') window.JobSimCoaches.setAnimationState('supportive');
  }

  function prepareAudioMeter() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      audioMeterError = 'Live microphone level display is not supported by this browser.';
      return;
    }
    try {
      audioContext = new AudioContextConstructor();
    } catch (error) {
      audioMeterError = `Live microphone level display could not start: ${error.message}`;
    }
  }

  function showAudioMeterError() {
    const waveform = document.querySelector('.virtual-waveform');
    if (waveform) waveform.hidden = true;
    const note = document.querySelector('.virtual-privacy-note');
    if (note && !note.textContent.includes(audioMeterError)) {
      note.textContent += ` ${audioMeterError} Speech recognition remains available.`;
    }
  }

  function startAudioMeter() {
    if (!audioContext || !stream || audioMeterFrame) return;
    try {
      if (!audioAnalyser) {
        audioAnalyser = audioContext.createAnalyser();
        audioAnalyser.fftSize = 64;
        audioContext.createMediaStreamSource(stream).connect(audioAnalyser);
      }
      audioContext.resume().catch(error => {
        audioMeterError = `Live microphone level display could not resume: ${error.message}`;
        showAudioMeterError();
        setStatus(`${audioMeterError} Speech recognition remains available.`);
      });
      const bars = document.querySelectorAll('.virtual-waveform i');
      const levels = new Uint8Array(audioAnalyser.frequencyBinCount);
      const draw = () => {
        if (!isListening || !audioAnalyser) {
          stopAudioMeter();
          return;
        }
        audioAnalyser.getByteFrequencyData(levels);
        bars.forEach((bar, index) => {
          const value = levels[Math.min(index, levels.length - 1)] / 255;
          bar.style.height = `${4 + Math.round(value * 22)}px`;
        });
        audioMeterFrame = requestAnimationFrame(draw);
      };
      audioMeterFrame = requestAnimationFrame(draw);
    } catch (error) {
      audioMeterError = `Live microphone level display could not start: ${error.message}`;
      showAudioMeterError();
      setStatus(`${audioMeterError} Speech recognition remains available.`);
    }
  }

  function stopAudioMeter() {
    if (audioMeterFrame) cancelAnimationFrame(audioMeterFrame);
    audioMeterFrame = null;
    document.querySelectorAll('.virtual-waveform i').forEach(bar => { bar.style.height = '4px'; });
  }

  function updateCallState(state) {
    if (state === 'speaking') {
      isListening = false;
      stopAudioMeter();
      setCallState('speaking', 'Maya is speaking. Your answer is not being recorded yet.');
    }
    else if (state === 'listening') {
      isListening = true;
      startAudioMeter();
      setCallState('listening', 'Listening. Speak at your own pace; click Stop listening when your answer is complete.');
    } else if (state === 'idle') {
      isListening = false;
      stopAudioMeter();
      if (!processing) setCallState('idle');
    } else if (state === 'processing') {
      isListening = false;
      stopAudioMeter();
      setCallState('processing', 'Speech recognition is reconnecting. Maya is processing your recorded answer.');
    } else if (state === 'error') {
      isListening = false;
      stopAudioMeter();
      setCallState('error');
    }
  }

  function updateClock() {
    const clock = document.getElementById('virtual-clock');
    if (!clock) return;
    const total = Math.floor((Date.now() - startedAt) / 1000);
    clock.textContent = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  function askCurrentQuestion() {
    if (current < 0 || current >= questions.length) {
      setCallState('idle', 'That was the final prepared question. End the interview to view your saved score and feedback.');
      return;
    }
    const question = questions[current];
    setCurrentPrompt(question.question);
    followUpMode = false;
    if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('curious');
    const callStage = document.querySelector('.virtual-stage');
    if (callStage) callStage.dataset.reaction = 'curious';
    setCallState('speaking', `Maya is asking question ${current + 1} of ${questions.length}.`);
    speakMaya(`Question ${current + 1}. ${question.question}`, () => startListening());
  }

  function startListening() {
    setTextEntryDisabled(false);
    if (textOnlyMode) {
      isListening = false;
      setCallState('idle', 'Type your answer below. Maya will evaluate it and respond before continuing.');
      return;
    }
    if (microphoneMuted) {
      setCallState('idle', 'Your microphone is muted. Turn it on, then select Repeat to hear this question again.');
      return;
    }
    const started = conversation.listen();
    if (!started) setCallState('error', 'Speech recognition could not start. Check microphone permission and try again.');
    else {
      isListening = true;
      startAudioMeter();
      setCallState('listening', 'Listening. Speak at your own pace; click Stop listening when your answer is complete.');
    }
  }

  function askedQuestions() {
    return questions.map(question => question.question).concat(followUpQuestions);
  }

  function showEvaluation(evaluation, source, method) {
    const panel = document.getElementById('answer-feedback');
    if (!panel || !evaluation) return;
    const score = Number(evaluation.scoreOutOf10 ?? Number(evaluation.score) / 10);
    const strengths = evaluation.strengths || [];
    const improvements = evaluation.improvementSuggestions || evaluation.missingConcepts || [];
    const dimensions = [['relevance', 'Relevance'], ['completeness', 'Completeness'], ['communication', 'Clarity'], ['confidence', 'Confidence'], ['examples', 'Examples']];
    const breakdown = evaluation.breakdown || {};
    const breakdownText = dimensions
      .filter(([key]) => Number.isFinite(Number(breakdown[key])))
      .map(([key, label]) => `${label} ${Math.round(Number(breakdown[key]))}%`)
      .join(' · ');
    document.getElementById('answer-source').textContent = source === 'ai'
      ? 'AI-generated response'
      : method === 'ai' ? 'Rubric response · AI score' : 'Transparent rubric';
    document.getElementById('answer-score').textContent = Number.isFinite(score) ? score.toFixed(1) : '—';
    document.getElementById('answer-breakdown').textContent = breakdownText || 'Detailed dimensions were not returned by the AI service.';
    document.getElementById('answer-strengths').textContent = strengths.join(' ') || evaluation.feedback || 'Your answer was recorded.';
    document.getElementById('answer-improvements').textContent = improvements.join(' ') || 'Continue using this clear, relevant approach.';
    panel.hidden = false;
  }

  function setTextEntryDisabled(disabled) {
    const field = document.getElementById('candidate-text-answer');
    const button = document.querySelector('[data-call="submit-text"]');
    if (field) field.disabled = disabled;
    if (button) button.disabled = disabled;
  }

  async function processAnswer(text) {
    if (processing || current < 0 || current >= questions.length) return;
    processing = true;
    setTextEntryDisabled(true);
    const question = questions[current];
    setCallState('processing', 'Maya is processing your recognized answer.');
    try {
      if (followUpMode) {
        const prompt = activePrompt;
        const turn = await api('POST', '/api/hr/evaluate', {
          questionId: question.id,
          answer: text,
          virtualInterview: true,
          conversationOnly: true,
          prompt,
          askedQuestions: askedQuestions(),
          conversationHistory
        });
        const textField = document.getElementById('candidate-text-answer');
        if (textField && textField.value.trim() === text.trim()) textField.value = '';
        showEvaluation(turn.evaluation, turn.conversationSource, turn.evaluationMethod);
        reactToScore(turn.evaluation && turn.evaluation.score);
        answers[question.id] = `${pendingAnswer}\n\nFollow-up: ${text}`;
        saveAnswers();
        await persistAnswers();
        conversationHistory.push({ question: prompt, answer: text });
        followUpQuestions.push(prompt);
        processing = false;
        if (turn.conversationNote) setStatus(turn.conversationNote);
        updateAIStatus(turn.conversationSource);
        const reply = turn.conversation && turn.conversation.spokenReply;
        speakAndContinue(reply || 'Thank you for clarifying. Let us continue to the next prepared question.', true);
      } else {
        const result = await api('POST', '/api/hr/evaluate', {
          questionId: question.id,
          answer: text,
          virtualInterview: true,
          askedQuestions: askedQuestions(),
          conversationHistory
        });
        const textField = document.getElementById('candidate-text-answer');
        if (textField && textField.value.trim() === text.trim()) textField.value = '';
        if (result.evaluation && Number.isFinite(Number(result.evaluation.score))) reactToScore(result.evaluation.score);
        showEvaluation(result.evaluation, result.conversationSource, result.evaluationMethod);
        pendingAnswer = text;
        answers[question.id] = text;
        saveAnswers();
        const conversationTurn = result.conversation;
        if (conversationTurn && conversationTurn.followUpQuestion) {
          setCurrentPrompt(conversationTurn.followUpQuestion, true);
          followUpMode = true;
          await persistAnswers();
          conversationHistory.push({ question: question.question, answer: text });
          followUpQuestions.push(conversationTurn.followUpQuestion);
          processing = false;
          const callStage = document.querySelector('.virtual-stage');
          if (callStage) callStage.dataset.reaction = 'confused';
          if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('confused');
          setCallState('follow_up', 'Maya has a follow-up question about your answer.');
          speakAndContinue(`${conversationTurn.spokenReply} ${conversationTurn.followUpQuestion}`, false);
        } else {
          await persistAnswers();
          conversationHistory.push({ question: question.question, answer: text });
          processing = false;
          if (result.conversationNote) setStatus(result.conversationNote);
          updateAIStatus(result.conversationSource);
          speakAndContinue(conversationTurn && conversationTurn.spokenReply || 'Thank you for sharing that. Let us move on to the next question.', true);
        }
      }
      updateProgress();
    } catch (error) {
      processing = false;
      pendingRecognizedAnswer = text;
      const retry = document.querySelector('[data-call="retry"]');
      const useAnswer = document.querySelector('[data-call="use-answer"]');
      if (retry) retry.disabled = false;
      if (useAnswer) { useAnswer.hidden = false; useAnswer.disabled = false; }
      const textField = document.getElementById('candidate-text-answer');
      if (textField && !textField.value) textField.value = text;
      setTextEntryDisabled(false);
      const friendly = /failed to fetch|internal server|API_KEY|anthropic|HTTP 5\d\d/i.test(error.message)
        ? 'Maya could not reach the interview service. Your answer is still available; please retry shortly.'
        : error.message;
      setCallState('error', `Your answer could not be saved: ${friendly} Select Retry answer or submit the text again.`);
      toast(friendly, 'error');
    }
  }

  function reviewAnswer(text) {
    pendingRecognizedAnswer = text;
    const transcript = document.getElementById('candidate-transcript');
    const retry = document.querySelector('[data-call="retry"]');
    const useAnswer = document.querySelector('[data-call="use-answer"]');
    if (transcript) transcript.textContent = text;
    retry.disabled = false;
    useAnswer.hidden = false;
    useAnswer.disabled = false;
    setCallState('review', 'Transcript captured. Maya will process it shortly; choose Retry answer to replace it or Use transcript to continue now.');
    reviewTimer = window.setTimeout(useRecognizedAnswer, 2500);
  }

  function useRecognizedAnswer() {
    if (!pendingRecognizedAnswer || processing) return;
    window.clearTimeout(reviewTimer);
    reviewTimer = null;
    const answer = pendingRecognizedAnswer;
    pendingRecognizedAnswer = '';
    document.querySelector('[data-call="retry"]').disabled = true;
    document.querySelector('[data-call="use-answer"]').hidden = true;
    document.querySelector('[data-call="use-answer"]').disabled = true;
    processAnswer(answer);
  }

  function speakAndContinue(text, advanceAfter) {
    setCallState('speaking', 'Maya is responding to your answer.');
    setStatus(text);
    speakMaya(text, () => {
      setTextEntryDisabled(false);
      if (advanceAfter) advanceQuestion();
      else startListening();
    });
  }

  function speakMaya(text, onEnd) {
    if (!speakerEnabled) {
      setCallState('speaking', text);
      window.setTimeout(() => {
        setCallState('idle', text);
        if (onEnd) onEnd();
      }, 0);
      return true;
    }
    const started = conversation && conversation.speak(text, onEnd);
    if (!started) {
      setCallState('speaking', text);
      window.setTimeout(() => {
        setCallState('idle', text);
        if (onEnd) onEnd();
      }, 0);
      return true;
    }
    return Boolean(started);
  }

  function reactToScore(value) {
    const score = Number(value);
    if (!Number.isFinite(score) || score < 0 || score > 100) return;
    const reaction = score >= 80 ? 'excellent' : score >= 60 ? 'encouraging' : score >= 40 ? 'reflective' : 'supportive';
    const callStage = document.querySelector('.virtual-stage');
    if (callStage) callStage.dataset.reaction = reaction;
    responseSticker = score >= 70 ? 'great-answer' : '';
    setVirtualSticker(responseSticker || 'thinking');
    if (window.JobSimCoaches) {
      window.JobSimCoaches.setScore(score);
      window.JobSimCoaches.setAnimationState(reaction);
    }
  }

  function advanceQuestion() {
    responseSticker = '';
    if (current < questions.length - 1) {
      current++;
      pendingAnswer = '';
      followUpMode = false;
      setCallState('next_question', 'Moving to the next prepared question.');
      setVirtualSticker('next-question');
      window.setTimeout(askCurrentQuestion, 450);
    } else {
      current = questions.length;
      setCallState('completed', 'All prepared questions are complete. Saving your interview report.');
      document.querySelector('[data-call="repeat"]').disabled = true;
      finishInterview(true);
    }
  }

  function saveAnswers() {
    sessionStorage.setItem(storeKey, JSON.stringify({ sig: questions.map(question => question.id).join(','), answers }));
  }

  function persistAnswers() {
    return api('PUT', `/api/rounds/${cfg.round}/answers`, { answers });
  }

  function updateProgress() {
    const answered = questions.filter(question => (answers[question.id] || '').trim()).length;
    const heading = document.querySelector('.virtual-call-header p');
    const bar = document.querySelector('.virtual-interview-progress');
    if (heading) heading.textContent = `${role} · ${answered} of ${questions.length} answered`;
    if (bar) {
      bar.setAttribute('aria-valuenow', String(answered));
      bar.querySelector('span').style.width = `${Math.round(answered / questions.length * 100)}%`;
    }
  }

  function updateControlIcon(button, name) {
    const icon = button.querySelector('[data-lucide]');
    if (!icon) {
      toast('Could not update an interview control icon. Reload the interview and try again.', 'error');
      return;
    }
    icon.setAttribute('data-lucide', name);
    icons();
  }

  function handleControls(event) {
    const button = event.target.closest('[data-call]');
    if (!button) return;
    const action = button.dataset.call;
    if (action === 'mic') {
      if (isListening && conversation) {
        setCallState('processing', 'Finishing your recording and preparing the transcript.');
        conversation.stopListening(false);
      } else if (!processing && !textOnlyMode) {
        startListening();
      }
    } else if (action === 'camera') {
      cameraDisabled = !cameraDisabled;
      stream.getVideoTracks().forEach(track => { track.enabled = !cameraDisabled; });
      document.getElementById('candidate-preview').classList.toggle('camera-disabled', cameraDisabled);
      document.getElementById('candidate-camera-off').hidden = !cameraDisabled;
      button.setAttribute('aria-pressed', String(!cameraDisabled));
      updateMediaStatus();
      updateControlIcon(button, cameraDisabled ? 'video-off' : 'video');
      button.querySelector('span').textContent = cameraDisabled ? 'Camera off' : 'Camera on';
    } else if (action === 'speaker') {
      speakerEnabled = !speakerEnabled;
      conversation.setSpeaker(speakerEnabled);
      button.setAttribute('aria-pressed', String(speakerEnabled));
      updateControlIcon(button, speakerEnabled ? 'volume-2' : 'volume-x');
      button.querySelector('span').textContent = speakerEnabled ? 'AI voice on' : 'AI voice off';
      if (speakerEnabled && activePrompt && !processing) speakPromptAgain();
      else if (!speakerEnabled) setCallState('idle', 'AI voice muted. Turn it on and select Repeat to hear the current prompt.');
    } else if (action === 'repeat') {
      if (!processing && activePrompt) speakPromptAgain();
    } else if (action === 'skip') {
      skipQuestion();
    } else if (action === 'retry') {
      window.clearTimeout(reviewTimer);
      reviewTimer = null;
      pendingRecognizedAnswer = '';
      document.querySelector('[data-call="use-answer"]').hidden = true;
      document.querySelector('[data-call="use-answer"]').disabled = true;
      document.querySelector('[data-call="retry"]').disabled = true;
      startListening();
    } else if (action === 'use-answer') {
      useRecognizedAnswer();
    } else if (action === 'done') {
      if (isListening && conversation) conversation.stopListening(false);
    } else if (action === 'submit-text') {
      const field = document.getElementById('candidate-text-answer');
      const text = field && field.value.trim();
      if (!text) {
        toast('Write an answer before submitting it.', 'warn');
        return;
      }
      if (isListening && conversation) {
        isListening = false;
        conversation.stopListening(true);
      }
      window.clearTimeout(reviewTimer);
      pendingRecognizedAnswer = '';
      setTextEntryDisabled(true);
      processAnswer(text);
    } else if (action === 'end') {
      finishInterview();
    }
  }

  function speakPromptAgain() {
    if (!activePrompt || !conversation) return;
    window.clearTimeout(reviewTimer);
    reviewTimer = null;
    pendingRecognizedAnswer = '';
    document.querySelector('[data-call="retry"]').disabled = true;
    document.querySelector('[data-call="use-answer"]').hidden = true;
    document.querySelector('[data-call="use-answer"]').disabled = true;
    if (isListening) {
      conversation.stopListening(true, speakPromptAfterListeningStops);
      return;
    }
    speakPromptAfterListeningStops();
  }

  function speakPromptAfterListeningStops() {
    if (!activePrompt || !conversation) return;
    const prompt = followUpMode ? activePrompt : `Question ${current + 1}. ${activePrompt}`;
    setCallState('speaking', 'Maya is repeating the current prompt.');
    speakMaya(prompt, () => startListening());
  }

  function skipQuestion() {
    if (processing || current < 0 || current >= questions.length) return;
    window.clearTimeout(reviewTimer);
    reviewTimer = null;
    pendingRecognizedAnswer = '';
    document.querySelector('[data-call="retry"]').disabled = true;
    document.querySelector('[data-call="use-answer"]').hidden = true;
    document.querySelector('[data-call="use-answer"]').disabled = true;
    if (isListening && conversation) {
      conversation.stopListening(true, advanceQuestion);
      return;
    }
    followUpMode = false;
    advanceQuestion();
  }

  function sayFarewell() {
    return new Promise(resolve => {
      let completed = false;
      const finish = () => {
        if (completed) return;
        completed = true;
        window.clearTimeout(timeout);
        resolve();
      };
      const timeout = window.setTimeout(finish, 4500);
      const onFarewell = () => {
        setCallState('completed', 'Maya has finished the interview. Your report is ready.');
        setVirtualSticker('thank-you');
        if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState('farewell');
        window.setTimeout(finish, 500);
      };
      if (!conversation || !conversation.speak('Thank you for your time today. Your interview is complete. I wish you every success with your preparation.', onFarewell)) {
        setCallState('farewell', 'Maya is finishing the interview.');
        onFarewell();
      }
    });
  }

  async function finishInterview(automatic = false) {
    if (submitting || processing) {
      if (processing) toast('Please wait for the current answer to finish processing, or close the call to discard it.', 'warn');
      return;
    }
    const answered = questions.filter(question => (answers[question.id] || '').trim()).length;
    if (!automatic) {
      const confirmed = await confirmDialog({
        title: answered ? 'End this interview?' : 'Leave this interview?',
        message: answered
          ? `Submit ${answered} answered question${answered === 1 ? '' : 's'} for scoring? Blank questions will score zero.`
          : 'No answers have been saved. Your active attempt can be continued from the dashboard.',
        confirmText: answered ? 'End and view results' : 'Leave interview'
      });
      if (!confirmed) return;
    }
    if (conversation && isListening) {
      await new Promise(resolve => conversation.stopListening(true, resolve));
    } else if (conversation) {
      conversation.stopListening(true);
    }
    window.clearTimeout(reviewTimer);
    reviewTimer = null;
    pendingRecognizedAnswer = '';
    if (!answered) {
      submitting = true;
      await sayFarewell();
      releaseMedia();
      sessionStorage.removeItem(storeKey);
      JobSim.setInterviewMode('complete');
      location.href = 'dashboard.html';
      return;
    }
    submitting = true;
    setCallState('completed', 'All answers are saved. Preparing your score and feedback.');
    const endButton = document.querySelector('[data-call="end"]');
    setLoading(endButton, true, 'Saving interview');
    try {
      await persistAnswers();
      const result = await api('POST', `/api/hr/submit`, {
        answers: questions.map(question => ({ questionId: question.id, answer: answers[question.id] || '' }))
      });
      await sayFarewell();
      releaseMedia();
      sessionStorage.removeItem(storeKey);
      JobSim.setInterviewMode('complete');
      location.href = 'results.html?id=' + encodeURIComponent(result.resultId);
    } catch (error) {
      submitting = false;
      setLoading(endButton, false);
      toast(error.message, 'error');
      setCallState('error', `Could not save your interview: ${error.message} Your camera and microphone are still active.`);
    }
  }

  function releaseMedia() {
    if (timer) clearInterval(timer);
    timer = null;
    window.clearTimeout(reviewTimer);
    reviewTimer = null;
    if (conversation) conversation.stop();
    conversation = null;
    stopAudioMeter();
    if (audioContext) audioContext.close().catch(error => console.error('Could not close the microphone level meter:', error.message));
    audioContext = null;
    audioAnalyser = null;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    document.body.classList.remove('virtual-interview-active');
  }

  window.addEventListener('beforeunload', event => {
    if (questions.length && !submitting) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  window.addEventListener('pagehide', releaseMedia);
  init();
};
