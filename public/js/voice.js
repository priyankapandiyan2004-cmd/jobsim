(function () {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const storageKey = 'jobsim_voice_preferences';
  let preferences = {};
  try { preferences = JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch (e) { preferences = {}; }
  let enabled = preferences.enabled !== false;
  let speed = Number(preferences.speed) || 1;
  let activeRecognition = null;
  let activeConversation = null;
  let activeUtterance = null;
  const selectedVoiceKey = 'jobsim_female_voice_uri';
  const femaleVoiceHints = /\b(?:female|woman|zira|samantha|jenny|aria|ava|sara|karen|susan|joanna|linda|allison|kendra|kimberly|salli|ivy|fiona|moira|tessa|kate|hazel|sonia|natasha|olivia|victoria|serena|helena)\b/i;

  function isFemaleVoice(voice) {
    const gender = typeof voice.gender === 'string' ? voice.gender.toLowerCase() : '';
    if (gender.includes('female')) return true;
    if (gender === 'male' || gender === 'masculine') return false;
    return femaleVoiceHints.test(`${voice.name || ''} ${voice.voiceURI || ''}`);
  }

  function resolveFemaleVoice() {
    if (!window.speechSynthesis) return null;
    const voices = window.speechSynthesis.getVoices().filter(voice =>
      /^en(?:-|$)/i.test(voice.lang) && isFemaleVoice(voice)
    );
    if (!voices.length) return null;
    let savedUri = '';
    try { savedUri = sessionStorage.getItem(selectedVoiceKey) || ''; } catch (e) { /* session storage is optional */ }
    if (savedUri) {
      const savedVoice = voices.find(voice => voice.voiceURI === savedUri);
      if (savedVoice) return savedVoice;
    }
    const voice = voices.find(item => /^en-US$/i.test(item.lang))
      || voices.find(item => /^en-GB$/i.test(item.lang))
      || voices[0];
    try { sessionStorage.setItem(selectedVoiceKey, voice.voiceURI); } catch (e) { /* session storage is optional */ }
    return voice;
  }

  function ensureFemaleVoice(timeout) {
    const voice = resolveFemaleVoice();
    if (voice) return Promise.resolve(voice);
    if (!window.speechSynthesis) return Promise.resolve(null);
    return new Promise(resolve => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        const selected = resolveFemaleVoice();
        if (selected) {
          settled = true;
          window.clearTimeout(timer);
          window.speechSynthesis.removeEventListener('voiceschanged', finish);
          resolve(selected);
        }
      };
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        window.speechSynthesis.removeEventListener('voiceschanged', finish);
        resolve(resolveFemaleVoice());
      }, timeout || 2500);
      window.speechSynthesis.addEventListener('voiceschanged', finish);
      finish();
    });
  }

  function setAssistantState(state) {
    if (window.JobSimCoaches) window.JobSimCoaches.setAnimationState(state);
  }

  function speakText(text, callbacks) {
    callbacks = callbacks || {};
    if (!enabled) {
      if (callbacks.onError) callbacks.onError('Maya’s voice is turned off. Turn voice on to hear the assistant.');
      return false;
    }
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      if (callbacks.onError) callbacks.onError('Text-to-speech is not supported in this browser.');
      return false;
    }
    const voice = resolveFemaleVoice();
    if (!voice) {
      if (callbacks.onError) callbacks.onError('No identifiable English female voice is available. Add an English female voice in your device settings and reload; JobSim will not switch to a male voice.');
      return false;
    }
    if (window.JobSimIntroMusic) window.JobSimIntroMusic.pauseForVoice();
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(String(text));
    utterance.rate = speed;
    utterance.volume = 1;
    utterance.voice = voice;
    activeUtterance = utterance;
    utterance.onstart = () => {
      setAssistantState('speaking');
      if (callbacks.onStart) callbacks.onStart();
    };
    utterance.onend = () => {
      if (activeUtterance !== utterance) return;
      activeUtterance = null;
      setAssistantState('idle');
      if (window.JobSimIntroMusic) window.JobSimIntroMusic.resumeAfterVoice();
      if (callbacks.onEnd) callbacks.onEnd();
    };
    utterance.onerror = event => {
      if (activeUtterance !== utterance || event.error === 'canceled' || event.error === 'interrupted') return;
      activeUtterance = null;
      setAssistantState('supportive');
      if (window.JobSimIntroMusic) window.JobSimIntroMusic.resumeAfterVoice();
      if (callbacks.onError) callbacks.onError('The browser could not speak using the selected female voice. Check voice settings and try again.');
    };
    try {
      window.speechSynthesis.speak(utterance);
      return true;
    } catch (error) {
      if (activeUtterance === utterance) activeUtterance = null;
      setAssistantState('supportive');
      if (window.JobSimIntroMusic) window.JobSimIntroMusic.resumeAfterVoice();
      if (callbacks.onError) callbacks.onError(`The browser could not start the selected female voice: ${error.message}`);
      return false;
    }
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    safeSave();
    if (!enabled) stopSpeaking();
    return enabled;
  }

  function stopSpeaking() {
    activeUtterance = null;
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    setAssistantState('idle');
    if (window.JobSimIntroMusic) window.JobSimIntroMusic.resumeAfterVoice();
  }

  if (window.speechSynthesis) {
    window.speechSynthesis.addEventListener('voiceschanged', resolveFemaleVoice);
    resolveFemaleVoice();
  }

  const safeSave = () => {
    try { localStorage.setItem(storageKey, JSON.stringify({ enabled, speed })); } catch (e) { /* storage is optional */ }
  };

  function create(host, options) {
    host.innerHTML = `<section class="voice-panel" aria-label="Voice interview controls">
      <div class="voice-avatar" aria-hidden="true"><span>M</span><i class="voice-wave"></i></div>
      <div class="voice-content">
        <div class="voice-heading"><strong>Maya · AI assistant</strong><span class="voice-state" data-voice-state>Voice ready</span></div>
        <p class="voice-status" data-voice-status aria-live="polite">${options.listen === false ? 'Use the controls to hear the task instructions.' : 'Use the controls to hear the question or answer with your microphone. You can also type.'}</p>
        ${options.listen === false ? '' : '<div class="voice-transcript" data-voice-transcript aria-live="polite">Your live transcript will appear here.</div>'}
        <div class="voice-controls">
          <button type="button" class="btn btn-outline btn-sm" data-voice="repeat">Repeat question</button>
          ${options.getOptions ? '<button type="button" class="btn btn-outline btn-sm" data-voice="options">Read options again</button>' : ''}
          <button type="button" class="btn btn-outline btn-sm" data-voice="pause">Pause voice</button>
          <button type="button" class="btn btn-outline btn-sm" data-voice="resume">Resume voice</button>
          <button type="button" class="btn btn-outline btn-sm" data-voice="toggle"></button>
          <label class="voice-speed">Speed <select data-voice-speed aria-label="Speech speed"><option value="0.75">0.75x</option><option value="1">1x</option><option value="1.25">1.25x</option><option value="1.5">1.5x</option></select></label>
          ${options.listen === false ? '' : '<button type="button" class="btn btn-primary btn-sm" data-voice="record"><i data-lucide="mic"></i>Start microphone</button><button type="button" class="btn btn-outline btn-sm" data-voice="stop-record" disabled>Stop recording</button>'}
        </div>
        <p class="voice-fallback small muted" data-voice-fallback></p>
      </div>
    </section>`;

    const status = host.querySelector('[data-voice-status]');
    const state = host.querySelector('[data-voice-state]');
    const transcript = host.querySelector('[data-voice-transcript]');
    const fallback = host.querySelector('[data-voice-fallback]');
    const record = host.querySelector('[data-voice="record"]');
    const stopRecord = host.querySelector('[data-voice="stop-record"]');
    const toggle = host.querySelector('[data-voice="toggle"]');
    const speedSelect = host.querySelector('[data-voice-speed]');
    let recognition = null;

    const showState = value => {
      state.textContent = value;
      state.classList.toggle('is-speaking', value === 'AI speaking');
      state.classList.toggle('is-listening', value === 'Listening');
      host.classList.toggle('is-speaking', value === 'AI speaking');
      host.classList.toggle('is-listening', value === 'Listening');
      setAssistantState(value === 'AI speaking' ? 'speaking' : value === 'Listening' ? 'listening' : 'idle');
    };
    const setStatus = value => { status.textContent = value; };
    const updateToggle = () => { toggle.textContent = enabled ? 'Voice on' : 'Voice off'; toggle.setAttribute('aria-pressed', String(enabled)); };

    speedSelect.value = String(speed);
    updateToggle();
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      fallback.textContent = 'Text-to-speech is not supported in this browser. Questions remain visible on screen.';
      host.querySelectorAll('[data-voice="repeat"], [data-voice="options"], [data-voice="pause"], [data-voice="resume"]').forEach(button => { button.disabled = true; });
    }
    if (!Recognition && options.listen !== false) {
      fallback.textContent = [fallback.textContent, 'Speech recognition is not supported in this browser. Type your answer in the answer box instead.'].filter(Boolean).join(' ');
      record.disabled = true;
    }

    function speak(text, onEnd) {
      if (!text) return false;
      return speakText(text, {
        onStart: () => showState('AI speaking'),
        onEnd: () => { showState('Voice ready'); if (typeof onEnd === 'function') onEnd(); },
        onError: message => { showState('Voice ready'); setStatus(message); fallback.textContent = message; }
      });
    }

    function stopListening() {
      if (recognition) recognition.stop();
    }

    host.addEventListener('click', event => {
      const button = event.target.closest('[data-voice]');
      if (!button) return;
      const action = button.dataset.voice;
      if (action === 'repeat') speak(options.getQuestion());
      if (action === 'options' && options.getOptions) speak(options.getOptions());
      if (action === 'pause' && window.speechSynthesis) { window.speechSynthesis.pause(); showState('Voice paused'); }
      if (action === 'resume' && window.speechSynthesis) { window.speechSynthesis.resume(); showState('AI speaking'); }
      if (action === 'toggle') {
        setEnabled(!enabled);
        updateToggle();
        if (!enabled) showState('Voice off');
        else showState('Voice ready');
      }
      if (action === 'record' && options.listen !== false) {
        if (!Recognition) return;
        try {
          recognition = new Recognition();
          activeRecognition = recognition;
          recognition.lang = 'en-US';
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.onstart = () => {
            record.disabled = true;
            stopRecord.disabled = false;
            showState('Listening');
            setStatus('Listening. Speak clearly, then select Stop recording.');
            transcript.textContent = 'Listening for your answer...';
            if (options.onListening) options.onListening(true);
          };
          recognition.onresult = resultEvent => {
            const finalParts = [], interimParts = [];
            for (let i = 0; i < resultEvent.results.length; i++) {
              const result = resultEvent.results[i];
              (result.isFinal ? finalParts : interimParts).push(result[0].transcript.trim());
            }
            const finalText = finalParts.filter(Boolean).join(' ');
            const interimText = interimParts.filter(Boolean).join(' ');
            if (transcript) transcript.textContent = finalText || interimText || 'Listening...';
            if (options.onTranscript && finalText) options.onTranscript(finalText);
            if (options.onInterim) options.onInterim(interimText);
          };
          recognition.onerror = errorEvent => {
            const messages = {
              'not-allowed': 'Microphone permission was denied. Allow microphone access or type your answer instead.',
              'service-not-allowed': 'The speech service is temporarily unavailable. Check your connection, then retry or type your answer.',
              network: 'The speech service could not connect. Check your connection, then select Start microphone to retry or type your answer.',
              'no-speech': 'No speech was detected. Try again or type your answer.',
              'audio-capture': 'The microphone is unavailable. Check its connection and browser permission, then retry.'
            };
            const message = messages[errorEvent.error] || 'Speech recognition stopped unexpectedly. Check your microphone and connection, then retry or type your answer.';
            setStatus(message);
            if (options.onError) options.onError(message);
          };
          recognition.onend = () => {
            record.disabled = false;
            stopRecord.disabled = true;
            if (activeRecognition === recognition) activeRecognition = null;
            showState('Voice ready');
            if (options.onListening) options.onListening(false);
          };
          recognition.start();
        } catch (error) {
          record.disabled = false;
          stopRecord.disabled = true;
          const message = 'Could not start the microphone. Check browser permission or type your answer.';
          setStatus(message);
          if (options.onError) options.onError(message);
        }
      }
      if (action === 'stop-record') stopListening();
    });

    speedSelect.addEventListener('change', () => {
      speed = Number(speedSelect.value);
      safeSave();
      stopSpeaking();
      showState('Voice ready');
    });
    return {
      speak,
      setStatus,
      setTranscript: text => { if (transcript) transcript.textContent = text || 'Your live transcript will appear here.'; },
      stop() {
        if (recognition) recognition.stop();
        stopSpeaking();
      }
    };
  }

  function createConversation(options) {
    let recognition = null, speakerEnabled = enabled, discardAnswer = false, disposed = false;
    let recorder = null, audioChunks = [], finalTranscript = '', interimTranscript = '';
    let stopRequested = false, fallbackRequested = false, fallbackError = '', transcriptionInProgress = false;
    let pendingStopCallback = null, startNotified = false;
    const setState = state => {
      setAssistantState(state);
      if (options.onState) options.onState(state);
    };

    function speak(text, onEnd) {
      if (disposed || !speakerEnabled) {
        if (options.onError) options.onError('Turn on Maya’s voice to hear the interviewer.');
        return false;
      }
      return speakText(text, {
        onStart: () => setState('speaking'),
        onEnd: () => { setState('idle'); if (onEnd) onEnd(); },
        onError: message => { setState('idle'); if (options.onError) options.onError(message); }
      });
    }

    const canRecord = () => Boolean(options.stream && window.MediaRecorder);
    const canTranscribe = () => canRecord() && typeof options.transcribe === 'function';

    function startRecording() {
      if (!canRecord()) return false;
      const supportedTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mimeType = typeof window.MediaRecorder.isTypeSupported === 'function'
        ? supportedTypes.find(type => window.MediaRecorder.isTypeSupported(type))
        : '';
      try {
        recorder = new window.MediaRecorder(options.stream, mimeType ? { mimeType } : undefined);
        audioChunks = [];
        recorder.ondataavailable = event => {
          if (event.data && event.data.size) audioChunks.push(event.data);
        };
        recorder.onerror = () => {
          if (options.onError) options.onError('Microphone recording stopped unexpectedly. Retry your answer or type it instead.');
        };
        recorder.start(1000);
        return true;
      } catch (error) {
        recorder = null;
        if (options.onError) options.onError('Microphone audio backup could not start. Check your microphone permission and retry.');
        return false;
      }
    }

    function stopRecording() {
      const currentRecorder = recorder;
      if (!currentRecorder) return Promise.resolve(null);
      if (currentRecorder.state === 'inactive') {
        recorder = null;
        const recording = new Blob(audioChunks, { type: currentRecorder.mimeType || 'audio/webm' });
        audioChunks = [];
        return Promise.resolve(recording);
      }
      return new Promise(resolve => {
        currentRecorder.addEventListener('stop', () => {
          if (recorder === currentRecorder) recorder = null;
          const recording = new Blob(audioChunks, { type: currentRecorder.mimeType || 'audio/webm' });
          audioChunks = [];
          resolve(recording);
        }, { once: true });
        try {
          currentRecorder.stop();
        } catch (error) {
          if (recorder === currentRecorder) recorder = null;
          resolve(null);
        }
      });
    }

    function publishTranscript() {
      if (options.onTranscript) options.onTranscript(finalTranscript.trim(), interimTranscript.trim());
    }

    function deliverAnswer(text) {
      if (disposed || discardAnswer) return;
      setState('idle');
      if (options.onListeningEnd) options.onListeningEnd(String(text || '').trim());
    }

    async function transcribeRecording(message) {
      if (transcriptionInProgress || disposed || discardAnswer) return;
      transcriptionInProgress = true;
      setState('processing');
      try {
        const recording = await stopRecording();
        if (!recording || !recording.size) throw new Error('No microphone audio was captured. Check the microphone and retry.');
        if (!canTranscribe()) throw new Error('The server speech-to-text backup is not configured. Retry browser recognition or type your answer instead.');
        const text = await options.transcribe(recording);
        if (typeof text !== 'string' || !text.trim()) throw new Error('No words were recognized. Please retry and speak clearly.');
        finalTranscript = text.trim();
        interimTranscript = '';
        publishTranscript();
        deliverAnswer(finalTranscript);
      } catch (error) {
        const friendly = error && error.message
          ? error.message
          : message || 'Speech recognition could not connect. Please check your connection and retry.';
        setState('error');
        if (options.onError) options.onError(friendly);
      } finally {
        transcriptionInProgress = false;
      }
    }

    function finishListening() {
      if (discardAnswer || disposed) {
        stopRecording();
        const callback = pendingStopCallback;
        pendingStopCallback = null;
        if (callback) callback();
        return;
      }
      if ((fallbackRequested || !finalTranscript.trim()) && canTranscribe()) {
        transcribeRecording(fallbackError);
        return;
      }
      stopRecording();
      const callback = pendingStopCallback;
      pendingStopCallback = null;
      if (callback) callback();
      const transcript = (finalTranscript || interimTranscript).trim();
      if (!transcript) {
        setState('error');
        const message = fallbackRequested && !canTranscribe()
          ? `${fallbackError} The server transcription backup is not configured. Retry browser recognition or type your answer.`
          : fallbackError || 'No speech was recognized. Check your microphone and connection, then retry or type your answer.';
        if (options.onError) options.onError(message);
        return;
      }
      if (fallbackRequested) {
        setState('error');
        if (options.onError) options.onError(`${fallbackError} The server transcription backup is not configured. Your captured words remain visible; retry or edit the answer before submitting.`);
        return;
      }
      deliverAnswer(transcript);
    }

    function startRecognition() {
      if (disposed || discardAnswer || stopRequested || !Recognition) return false;
      let currentRecognition;
      try {
        currentRecognition = new Recognition();
      } catch (error) {
        fallbackError = 'Browser speech recognition could not start.';
        if (canTranscribe()) {
          fallbackRequested = true;
          stopRequested = true;
          transcribeRecording(fallbackError);
          return true;
        }
        stopRequested = true;
        stopRecording();
        if (options.onError) options.onError('Browser speech recognition could not start. Check microphone permission and retry, or type your answer.');
        return false;
      }
      recognition = currentRecognition;
      const transcriptBeforeSession = finalTranscript;
      currentRecognition.lang = 'en-US';
      currentRecognition.continuous = true;
      currentRecognition.interimResults = true;
      currentRecognition.onstart = () => {
        if (!startNotified) {
          startNotified = true;
          setState('listening');
          if (options.onListeningStart) options.onListeningStart();
        }
      };
      currentRecognition.onresult = event => {
        const finalParts = [], interimParts = [];
        for (let index = 0; index < event.results.length; index++) {
          const result = event.results[index];
          const text = result[0].transcript.trim();
          if (!text) continue;
          (result.isFinal ? finalParts : interimParts).push(text);
        }
        finalTranscript = [transcriptBeforeSession, finalParts.join(' ')].filter(Boolean).join(' ');
        interimTranscript = interimParts.join(' ');
        publishTranscript();
      };
      currentRecognition.onerror = event => {
        if (event.error === 'aborted' || event.error === 'no-speech') return;
        const messages = {
          network: 'Browser speech recognition lost its network connection.',
          'service-not-allowed': 'The browser speech service is temporarily unavailable.',
          'not-allowed': 'Browser microphone access was denied.',
          'audio-capture': 'The browser could not access the microphone.'
        };
        fallbackError = messages[event.error] || 'Browser speech recognition stopped unexpectedly.';
        fallbackRequested = true;
        if (canTranscribe()) {
          stopRequested = true;
          setState('processing');
          try { currentRecognition.stop(); } catch (error) { finishListening(); }
        } else {
          stopRequested = true;
          setState('error');
          try { currentRecognition.stop(); } catch (error) { finishListening(); }
        }
      };
      currentRecognition.onend = () => {
        if (recognition === currentRecognition) recognition = null;
        if (disposed || discardAnswer) {
          finishListening();
          return;
        }
        if (stopRequested || fallbackRequested) {
          finishListening();
          return;
        }
        if (Recognition) {
          try {
            startRecognition();
          } catch (error) {
            fallbackError = 'Browser speech recognition stopped unexpectedly.';
            if (canTranscribe()) {
              fallbackRequested = true;
              stopRequested = true;
              transcribeRecording(fallbackError);
            } else {
              stopRequested = true;
              discardAnswer = true;
              setState('error');
              if (options.onError) options.onError('Voice recognition stopped. Check your connection, then select Retry answer.');
            }
          }
        }
      };
      try {
        currentRecognition.start();
        return true;
      } catch (error) {
        if (recognition === currentRecognition) recognition = null;
        if (canTranscribe()) {
          fallbackRequested = true;
          stopRequested = true;
          transcribeRecording('Browser speech recognition could not start.');
          return true;
        }
        if (options.onError) options.onError('Voice recognition could not start. Check your browser microphone permission and retry.');
        return false;
      }
    }

    function listen() {
      if (disposed || recognition || recorder || transcriptionInProgress) return false;
      if (!Recognition && !canRecord()) {
        if (options.onError) options.onError('Voice recognition is not available in this browser. Use Chrome or Edge with microphone permission.');
        return false;
      }
      discardAnswer = false;
      stopRequested = false;
      fallbackRequested = false;
      fallbackError = '';
      finalTranscript = '';
      interimTranscript = '';
      startNotified = false;
      if (canRecord() && !startRecording()) {
        if (!Recognition) return false;
      }
      if (!Recognition) {
        startNotified = true;
        setState('listening');
        if (options.onListeningStart) options.onListeningStart();
        return true;
      }
      return startRecognition();
    }

    function stopListening(discard, onStopped) {
      discardAnswer = Boolean(discard);
      stopRequested = true;
      if (onStopped) pendingStopCallback = onStopped;
      if (recognition) {
        try {
          if (discardAnswer) recognition.abort();
          else recognition.stop();
        } catch (error) {
          finishListening();
        }
        return;
      }
      if (transcriptionInProgress) return;
      if (discardAnswer) {
        stopRecording();
        const callback = pendingStopCallback;
        pendingStopCallback = null;
        if (callback) callback();
      } else {
        finishListening();
      }
    }

    const controller = {
      speak,
      listen,
      stopListening,
      setSpeaker(value) {
        speakerEnabled = Boolean(value);
        setEnabled(speakerEnabled);
        if (!speakerEnabled) {
          setState('idle');
        }
        return speakerEnabled;
      },
      stop() {
        disposed = true;
        stopListening(true);
        stopSpeaking();
        setState('idle');
        if (activeConversation === controller) activeConversation = null;
      }
    };
    activeConversation = controller;
    return controller;
  }

  window.JobSimVoice = {
    create,
    createConversation,
    speakText,
    stopSpeaking,
    ensureFemaleVoice: () => ensureFemaleVoice(),
    isEnabled: () => enabled,
    setEnabled,
    hasFemaleVoice: () => Boolean(resolveFemaleVoice()),
    conversationSupport: () => ({
      recognition: Boolean(Recognition),
      speech: Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance),
      media: Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
      recording: Boolean(window.MediaRecorder && window.MediaRecorder.isTypeSupported)
    })
  };
  window.addEventListener('beforeunload', () => {
    if (activeRecognition) activeRecognition.stop();
    if (activeConversation) activeConversation.stop();
    stopSpeaking();
  });
})();
