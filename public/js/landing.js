(function () {
  const menu = document.getElementById('mode-menu');
  const enterPortal = document.getElementById('enter-portal');
  const introVideo = document.getElementById('intro-video');
  const videoReplay = document.getElementById('video-replay');
  const introMusic = document.getElementById('intro-music');
  const musicToggle = document.getElementById('intro-music-toggle');
  const musicStatus = document.getElementById('intro-music-status');
  const musicPreferenceKey = 'jobsim_intro_music';
  const musicVolume = 0.16;
  let musicEnabled = false;
  let introActive = true;
  let voicePaused = false;
  let waitingForGesture = false;
  let fadeFrame = 0;
  let playbackGeneration = 0;

  try { musicEnabled = sessionStorage.getItem(musicPreferenceKey) === 'on'; } catch (error) { musicEnabled = false; }

  function setMusicStatus(text) {
    musicStatus.textContent = text;
  }

  function updateMusicButton() {
    musicToggle.setAttribute('aria-pressed', String(musicEnabled));
    musicToggle.setAttribute('aria-label', musicEnabled ? 'Turn intro music off' : 'Turn intro music on');
    musicToggle.querySelector('span').textContent = musicEnabled ? 'Music on' : 'Music off';
    const icon = musicToggle.querySelector('[data-lucide]');
    if (icon) {
      icon.setAttribute('data-lucide', musicEnabled ? 'volume-2' : 'volume-x');
      if (window.lucide && window.lucide.createIcons) window.lucide.createIcons({ nodes: [musicToggle] });
    }
  }

  function fadeTo(target, duration, onComplete) {
    if (fadeFrame) window.cancelAnimationFrame(fadeFrame);
    const startVolume = introMusic.volume;
    const startedAt = performance.now();
    const tick = now => {
      const progress = Math.max(0, Math.min(1, (now - startedAt) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      introMusic.volume = startVolume + (target - startVolume) * eased;
      if (progress < 1) fadeFrame = window.requestAnimationFrame(tick);
      else {
        fadeFrame = 0;
        if (onComplete) onComplete();
      }
    };
    fadeFrame = window.requestAnimationFrame(tick);
  }

  function startMusic() {
    if (!musicEnabled || !introActive || voicePaused || introVideo.paused) return;
    const generation = ++playbackGeneration;
    introMusic.loop = true;
    introMusic.volume = 0;
    const duration = Number.isFinite(introMusic.duration) && introMusic.duration > 0 ? introMusic.duration : 5;
    introMusic.currentTime = introVideo.currentTime % duration;
    const playback = introMusic.play();
    if (!playback || typeof playback.then !== 'function') {
      fadeTo(musicVolume, 450);
      return;
    }
    playback.then(() => {
      if (generation !== playbackGeneration || !musicEnabled || !introActive || voicePaused) return;
      waitingForGesture = false;
      setMusicStatus('Intro music is on.');
      fadeTo(musicVolume, 450);
    }).catch(() => {
      if (generation !== playbackGeneration) return;
      waitingForGesture = true;
      setMusicStatus('Music is ready. Click or tap the page to allow playback.');
    });
  }

  function stopMusic(duration) {
    const generation = ++playbackGeneration;
    waitingForGesture = false;
    if (introMusic.paused) {
      if (fadeFrame) window.cancelAnimationFrame(fadeFrame);
      fadeFrame = 0;
      introMusic.volume = 0;
      return;
    }
    fadeTo(0, duration, () => {
      if (generation !== playbackGeneration) return;
      introMusic.pause();
    });
  }

  function saveMusicPreference() {
    try { sessionStorage.setItem(musicPreferenceKey, musicEnabled ? 'on' : 'off'); } catch (error) { /* session storage is optional */ }
  }

  function playIntro() {
    const playback = introVideo.play();
    if (playback && typeof playback.then === 'function') {
      playback.then(() => { videoReplay.hidden = true; })
        .catch(() => { videoReplay.hidden = false; });
    }
  }

  enterPortal.addEventListener('click', () => {
    introActive = false;
    introVideo.pause();
    musicToggle.disabled = true;
    menu.classList.add('is-visible');
    enterPortal.setAttribute('aria-expanded', 'true');
    menu.scrollIntoView({ behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    menu.querySelector('.mode-card a').focus({ preventScroll: true });
  });

  videoReplay.addEventListener('click', () => {
    introVideo.currentTime = 0;
    playIntro();
  });
  musicToggle.addEventListener('click', () => {
    musicEnabled = !musicEnabled;
    saveMusicPreference();
    updateMusicButton();
    if (musicEnabled) {
      setMusicStatus('Starting intro music.');
      startMusic();
    } else {
      setMusicStatus('Intro music is off.');
      stopMusic(320);
    }
  });
  introVideo.addEventListener('play', startMusic);
  introVideo.addEventListener('pause', () => stopMusic(360));
  introVideo.addEventListener('timeupdate', () => {
    if (!musicEnabled || introMusic.paused || !Number.isFinite(introMusic.duration) || introMusic.duration <= 0) return;
    const expected = introVideo.currentTime % introMusic.duration;
    if (Math.abs(introMusic.currentTime - expected) > 0.65) introMusic.currentTime = expected;
  });
  document.addEventListener('pointerdown', () => {
    if (waitingForGesture) startMusic();
  }, true);
  document.addEventListener('keydown', () => {
    if (waitingForGesture) startMusic();
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMusic(250);
    else if (musicEnabled) startMusic();
  });
  introMusic.addEventListener('error', () => {
    setMusicStatus('The local intro music file could not be loaded.');
    musicToggle.disabled = true;
  });
  introVideo.addEventListener('error', () => {
    videoReplay.textContent = 'Video unavailable';
    videoReplay.disabled = true;
    videoReplay.hidden = false;
  });
  window.JobSimIntroMusic = {
    pauseForVoice() {
      voicePaused = true;
      stopMusic(220);
    },
    resumeAfterVoice() {
      voicePaused = false;
      if (musicEnabled && introActive && !introVideo.paused) startMusic();
    }
  };
  window.addEventListener('pagehide', () => {
    playbackGeneration++;
    introMusic.pause();
  });
  updateMusicButton();
  playIntro();

  if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
})();
