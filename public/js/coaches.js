(function () {
  const page = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
  document.body.dataset.page = page;
  const contexts = {
    index: "We're here to help you prepare with confidence.",
    login: 'Welcome back. Your saved progress will be ready after you sign in.',
    register: 'Start wherever you are. We’ll help you build confidence one round at a time.',
    dashboard: "Let's take a look at your progress and choose a useful next step.",
    aptitude: "Take each question one at a time. Steady focus goes a long way.",
    coding: 'Read the constraints, outline your approach, then test it carefully.',
    technical: "Explain your reasoning clearly, one step at a time.",
    hr: "Use a specific example and share what you learned from it.",
    results: 'Your feedback is based on the score saved for this assessment.',
    history: 'Every attempt is a chance to learn and improve.',
    profile: 'Your profile keeps your practice journey organized.',
    admin: 'Your JobSim workspace is ready.'
  };
  const faceMarkup = () => `<svg class="assistant-face-motion" viewBox="0 0 1536 1024" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <path class="assistant-eye-blink assistant-eye-left" d="M711 255 Q742 232 772 255 Q742 271 711 255Z"/>
    <path class="assistant-eye-blink assistant-eye-right" d="M794 236 Q826 214 858 236 Q826 252 794 236Z"/>
    <ellipse class="assistant-mouth-motion" cx="813" cy="354" rx="16" ry="8"/>
    <path class="assistant-hand-trail" d="M1170 520q62-70 124-48m-118 64q48-40 96-28" fill="none"/>
  </svg>`;
  const assistantMarkup = () => `<img class="assistant-character-image" src="media/ai-interviewer.png" alt="Maya, your AI interview assistant" loading="lazy">${faceMarkup()}<span class="assistant-sparkle assistant-sparkle-one" aria-hidden="true"></span><span class="assistant-sparkle assistant-sparkle-two" aria-hidden="true"></span>`;
  window.JobSimAssistantMarkup = assistantMarkup;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const blinkTargets = new WeakSet();
  function scheduleBlink(character) {
    if (blinkTargets.has(character)) return;
    blinkTargets.add(character);
    const eyes = character.querySelectorAll('.assistant-eye-blink');
    const blink = () => {
      if (!character.isConnected || reducedMotion.matches) return;
      window.setTimeout(() => {
        if (!character.isConnected || reducedMotion.matches) return;
        eyes.forEach(eye => eye.classList.add('is-blinking'));
        window.setTimeout(() => {
          eyes.forEach(eye => eye.classList.remove('is-blinking'));
          blink();
        }, 130);
      }, 1800 + Math.random() * 3400);
    };
    blink();
  }
  function observeCharacters(root) {
    if (root.matches && root.matches('.coach-character-scene, .welcome-illustration')) scheduleBlink(root);
    root.querySelectorAll && root.querySelectorAll('.coach-character-scene, .welcome-illustration').forEach(scheduleBlink);
  }
  const widget = document.createElement('aside');
  widget.className = 'coach-widget has-character';
  widget.dataset.state = 'guiding';
  widget.innerHTML = `<div class="coach-character-scene" data-state="idle" aria-hidden="true">${assistantMarkup()}</div>
    <button class="coach-toggle" type="button" aria-expanded="false" aria-controls="coach-panel" aria-label="Open Maya's assistant panel">
      <span class="coach-toggle-mark" aria-hidden="true">M</span><span class="coach-toggle-label">Maya · AI guide</span><span class="coach-toggle-chevron" aria-hidden="true"></span>
    </button>
    <section class="coach-panel" id="coach-panel" aria-label="Maya, your AI interview assistant" hidden>
      <div class="coach-panel-head"><div><strong>Maya</strong><span>Your JobSim AI assistant</span></div><span class="coach-live-dot" aria-hidden="true"></span></div>
      <p class="coach-message" aria-live="polite">${contexts[page] || contexts.dashboard}</p>
      <button class="coach-speak" type="button" aria-pressed="false"><i data-lucide="volume-2"></i><span>Listen to Maya</span></button>
      <p class="coach-speak-status" aria-live="polite"></p>
      <p class="coach-score" hidden></p>
    </section>`;
  document.body.appendChild(widget);
  observeCharacters(widget);
  if ('MutationObserver' in window) {
    const characterObserver = new MutationObserver(records => records.forEach(record =>
      record.addedNodes.forEach(node => { if (node.nodeType === 1) observeCharacters(node); })
    ));
    characterObserver.observe(document.body, { childList: true, subtree: true });
  }
  const toggle = widget.querySelector('.coach-toggle');
  const panel = widget.querySelector('.coach-panel');
  const message = widget.querySelector('.coach-message');
  const scoreNote = widget.querySelector('.coach-score');
  const speakButton = widget.querySelector('.coach-speak');
  const speakStatus = widget.querySelector('.coach-speak-status');
  let speechGeneration = 0;
  let contextMessage = contexts[page] || contexts.dashboard;
  if (window.lucide && window.lucide.createIcons) window.lucide.createIcons({ nodes: [speakButton] });

  function setOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    widget.classList.toggle('is-open', open);
  }

  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  speakButton.addEventListener('click', () => {
    if (!window.JobSimVoice) {
      speakStatus.textContent = 'Maya’s voice service is unavailable on this page.';
      return;
    }
    if (speakButton.getAttribute('aria-pressed') === 'true') {
      speechGeneration++;
      window.JobSimVoice.stopSpeaking();
      speakButton.setAttribute('aria-pressed', 'false');
      speakButton.querySelector('span').textContent = 'Listen to Maya';
      speakStatus.textContent = 'Voice stopped.';
      return;
    }
    const generation = ++speechGeneration;
    const started = window.JobSimVoice.speakText(message.textContent, {
      onEnd: () => {
        if (generation !== speechGeneration) return;
        speakButton.setAttribute('aria-pressed', 'false');
        speakButton.querySelector('span').textContent = 'Listen to Maya';
        speakStatus.textContent = 'Maya finished speaking.';
      },
      onError: error => {
        if (generation !== speechGeneration) return;
        speakButton.setAttribute('aria-pressed', 'false');
        speakButton.querySelector('span').textContent = 'Listen to Maya';
        speakStatus.textContent = error;
      }
    });
    if (started) {
      speakButton.setAttribute('aria-pressed', 'true');
      speakButton.querySelector('span').textContent = 'Stop voice';
      speakStatus.textContent = 'Maya is speaking.';
    }
  });
  document.addEventListener('focusin', event => {
    if (!widget.contains(event.target) && widget.classList.contains('is-open')) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && widget.classList.contains('is-open')) {
      setOpen(false);
      toggle.focus();
    }
  });

  function setScore(value) {
    const score = Number(value);
    if (!Number.isFinite(score) || score < 0 || score > 100) return;
    const rounded = Math.round(score * 10) / 10;
    let state, feedback;
    if (score >= 80) {
      state = 'excellent';
      feedback = `Excellent work — you scored ${rounded}%. Keep building on what went well.`;
    } else if (score >= 60) {
      state = 'encouraging';
      feedback = `You scored ${rounded}%. A solid step forward; keep practising to strengthen your skills.`;
    } else if (score >= 40) {
      state = 'reflective';
      feedback = `You scored ${rounded}%. Review the feedback, then focus on one area at a time.`;
    } else {
      state = 'supportive';
      feedback = `You scored ${rounded}%. This is a starting point, not a setback. Let’s practise together.`;
    }
    widget.dataset.state = state;
    widget.dataset.reaction = state;
    widget.querySelectorAll('.assistant-character-scene, .welcome-illustration').forEach(character => {
      character.dataset.reaction = state;
      character.dataset.state = state;
    });
    message.textContent = feedback;
    scoreNote.textContent = `Latest saved score: ${rounded}%`;
    scoreNote.hidden = false;
    return state;
  }

  window.JobSimCoaches = {
    setScore,
    setAnimationState(state) {
      const allowed = ['idle', 'guiding', 'greeting', 'speaking', 'listening', 'thinking', 'processing', 'encouraging', 'excellent', 'reflective', 'supportive', 'confused', 'surprised', 'curious', 'laughing', 'excited', 'farewell'];
      const nextState = allowed.includes(state) ? state : 'idle';
      widget.dataset.state = nextState;
      widget.querySelectorAll('.assistant-character-scene, .welcome-illustration').forEach(character => {
        character.dataset.state = nextState;
      });
    },
    setContext(text) {
      if (typeof text !== 'string' || !text.trim()) return;
      contextMessage = text.trim();
      if (scoreNote.hidden) message.textContent = contextMessage;
    }
  };

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('ui-enter');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    const observeCards = root => root.querySelectorAll('.card, .mode-card, .role-match').forEach((card, index) => {
      card.style.setProperty('--ui-enter-delay', `${Math.min(index * 45, 270)}ms`);
      observer.observe(card);
    });
    observeCards(document);
    if ('MutationObserver' in window) {
      const mutations = new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType === 1) {
          if (node.matches('.card, .mode-card, .role-match')) observer.observe(node);
          observeCards(node);
        }
      })));
      mutations.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let frame = 0;
    document.addEventListener('pointermove', event => {
      const card = event.target.closest('.stat, .round-card, .mode-card, .practice-round-card, .role-match');
      if (!card || frame) return;
      frame = requestAnimationFrame(() => {
        const bounds = card.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width - 0.5;
        const y = (event.clientY - bounds.top) / bounds.height - 0.5;
        card.style.setProperty('--tilt-x', `${-y * 4}deg`);
        card.style.setProperty('--tilt-y', `${x * 4}deg`);
        card.classList.add('ui-tilt');
        frame = 0;
      });
    });
    document.addEventListener('pointerout', event => {
      const card = event.target.closest('.stat, .round-card, .mode-card, .practice-round-card, .role-match');
      if (card && !card.contains(event.relatedTarget)) {
        card.classList.remove('ui-tilt');
        card.style.removeProperty('--tilt-x');
        card.style.removeProperty('--tilt-y');
      }
    });
  }
})();
