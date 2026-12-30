(() => {
  'use strict';

  const ZOOM_MIN = 1;
  const ZOOM_MAX = 4;
  const ZOOM_STEP = 0.5;

  const CONTRAST_MODES = [
    { id: 'normal', label: 'Cor', spoken: 'Modo de cor normal' },
    { id: 'bw', label: 'P&B', spoken: 'Alto contraste preto e branco' },
    { id: 'yellow', label: 'Amarelo', spoken: 'Alto contraste amarelo' },
    { id: 'invert', label: 'Invertido', spoken: 'Cores invertidas' }
  ];

  const els = {
    app: document.getElementById('app'),
    video: document.getElementById('video'),
    canvas: document.getElementById('canvas'),
    statusBadge: document.getElementById('status-badge'),
    welcome: document.getElementById('welcome'),
    btnIniciar: document.getElementById('btn-iniciar'),
    btnInstalar: document.getElementById('btn-instalar'),
    btnAjuda: document.getElementById('btn-ajuda'),
    readerOverlay: document.getElementById('reader-overlay'),
    readerText: document.getElementById('reader-text'),
    btnFecharLeitor: document.getElementById('btn-fechar-leitor'),
    btnRepetirVoz: document.getElementById('btn-repetir-voz'),
    btnPararVoz: document.getElementById('btn-parar-voz'),
    btnVelocidade: document.getElementById('btn-velocidade'),
    btnZoomMenos: document.getElementById('btn-zoom-menos'),
    btnZoomMais: document.getElementById('btn-zoom-mais'),
    btnLer: document.getElementById('btn-ler'),
    btnCongelar: document.getElementById('btn-congelar'),
    labelCongelar: document.getElementById('label-congelar'),
    btnContraste: document.getElementById('btn-contraste'),
    labelContraste: document.getElementById('label-contraste'),
    btnLanterna: document.getElementById('btn-lanterna'),
    labelLanterna: document.getElementById('label-lanterna')
  };

  const state = {
    stream: null,
    track: null,
    zoom: 1,
    contrastIndex: 0,
    isFrozen: false,
    isReading: false,
    torchOn: false,
    slowSpeech: true,
    lastText: '',
    deferredInstallPrompt: null
  };

  function supportsSpeech() {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  function pickPortugueseVoice() {
    if (!supportsSpeech()) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    return (
      voices.find((v) => /pt[-_]BR/i.test(v.lang)) ||
      voices.find((v) => /^pt/i.test(v.lang)) ||
      null
    );
  }

  function stopSpeech() {
    if (supportsSpeech()) {
      window.speechSynthesis.cancel();
    }
  }

  function speak(text, { interrupt = true } = {}) {
    if (!supportsSpeech() || !text) return;
    if (interrupt) stopSpeech();

    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickPortugueseVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = 'pt-BR';
    utterance.rate = state.slowSpeech ? 0.78 : 1.0;
    utterance.pitch = 1.0;

    window.speechSynthesis.speak(utterance);
  }

  function setStatus(text, mode = 'default') {
    if (!els.statusBadge) return;
    els.statusBadge.textContent = text;
    els.statusBadge.classList.toggle('is-busy', mode === 'busy');
    els.statusBadge.classList.toggle('is-frozen', mode === 'frozen');
  }

  function updateZoomUI() {
    document.documentElement.style.setProperty('--zoom-scale', String(state.zoom));
    const label = state.isFrozen
      ? `CONGELADO · ${state.zoom.toFixed(1)}x`
      : `ZOOM ${state.zoom.toFixed(1)}x`;
    setStatus(label, state.isFrozen ? 'frozen' : 'default');
  }

  async function applyHardwareZoomIfSupported(zoomValue) {
    if (!state.track || typeof state.track.getCapabilities !== 'function') return;
    const caps = state.track.getCapabilities();
    if (!caps || !caps.zoom) return;

    const clamped = Math.min(caps.zoom.max, Math.max(caps.zoom.min, zoomValue));
    try {
      await state.track.applyConstraints({ advanced: [{ zoom: clamped }] });
    } catch (_) {
      // Fallback silencioso para zoom CSS
    }
  }

  async function setZoom(nextZoom) {
    state.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number(nextZoom.toFixed(1))));
    await applyHardwareZoomIfSupported(state.zoom);
    updateZoomUI();
  }

  function cycleContrast() {
    state.contrastIndex = (state.contrastIndex + 1) % CONTRAST_MODES.length;
    const mode = CONTRAST_MODES[state.contrastIndex];
    if (els.app) els.app.dataset.contrast = mode.id;
    if (els.labelContraste) els.labelContraste.textContent = mode.label;
    speak(mode.spoken);
  }

  function drawCroppedFrameToCanvas() {
    const video = els.video;
    const canvas = els.canvas;
    if (!video || !canvas) return false;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return false;

    // Recorta a área central correspondente ao zoom mantendo a proporção real
    const cropRatio = 1 / state.zoom;
    const sw = Math.max(1, Math.round(vw * cropRatio));
    const sh = Math.max(1, Math.round(vh * cropRatio));
    const sx = Math.round((vw - sw) / 2);
    const sy = Math.round((vh - sh) / 2);

    const targetWidth = Math.min(1400, sw);
    const scale = targetWidth / sw;
    canvas.width = targetWidth;
    canvas.height = Math.max(1, Math.round(sh * scale));

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;

    ctx.filter =
      state.contrastIndex === 3
        ? 'invert(100%) grayscale(100%) contrast(185%)'
        : 'grayscale(100%) contrast(185%) brightness(108%)';

    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    ctx.filter = 'none';
    return true;
  }

  async function toggleFreeze() {
    if (!state.stream) {
      await startCamera();
      if (!state.stream) return;
    }

    if (!state.isFrozen) {
      const ok = drawCroppedFrameToCanvas();
      if (!ok) {
        speak('Aguarde a câmera carregar antes de congelar.');
        return;
      }
      state.isFrozen = true;
      if (els.canvas) els.canvas.hidden = false;
      if (els.video) els.video.hidden = true;
      if (els.btnCongelar) els.btnCongelar.setAttribute('aria-pressed', 'true');
      if (els.labelCongelar) els.labelCongelar.textContent = 'Soltar';
      updateZoomUI();
      speak('Imagem congelada.');
    } else {
      state.isFrozen = false;
      if (els.canvas) els.canvas.hidden = true;
      if (els.video) els.video.hidden = false;
      if (els.btnCongelar) els.btnCongelar.setAttribute('aria-pressed', 'false');
      if (els.labelCongelar) els.labelCongelar.textContent = 'Congelar';
      updateZoomUI();
      speak('Câmera liberada.');
    }
  }

  async function toggleTorch() {
    if (!state.track || typeof state.track.getCapabilities !== 'function') {
      speak('Lanterna não disponível neste aparelho.');
      return;
    }

    const caps = state.track.getCapabilities();
    if (!caps || !caps.torch) {
      speak('Lanterna não disponível neste aparelho.');
      return;
    }

    const nextState = !state.torchOn;
    try {
      await state.track.applyConstraints({ advanced: [{ torch: nextState }] });
      state.torchOn = nextState;
      if (els.btnLanterna) els.btnLanterna.setAttribute('aria-pressed', String(nextState));
      if (els.labelLanterna) els.labelLanterna.textContent = nextState ? 'Apagar' : 'Luz';
      speak(nextState ? 'Lanterna ligada.' : 'Lanterna desligada.');
    } catch (_) {
      speak('Não foi possível alterar a lanterna.');
    }
  }

  function extractOrderedLines(ocrData) {
    const lines = Array.isArray(ocrData?.lines) ? ocrData.lines : [];

    if (lines.length > 0) {
      const sorted = [...lines]
        .map((line) => ({
          text: (line.text || '').replace(/\s+/g, ' ').trim(),
          y0: line.bbox?.y0 ?? 0,
          h: Math.max(1, (line.bbox?.y1 ?? 0) - (line.bbox?.y0 ?? 0))
        }))
        .filter((l) => l.text.length > 0)
        .sort((a, b) => a.y0 - b.y0);

      const rows = [];
      for (const item of sorted) {
        const prev = rows[rows.length - 1];
        const tolerance = Math.min(prev?.h ?? item.h, item.h) * 0.45;
        if (prev && Math.abs(item.y0 - prev.y0) <= tolerance) {
          prev.parts.push(item.text);
          prev.y0 = Math.min(prev.y0, item.y0);
          prev.h = Math.max(prev.h, item.h);
        } else {
          rows.push({ parts: [item.text], y0: item.y0, h: item.h });
        }
      }

      return rows.map((r) => r.parts.join('  —  ')).join('\n');
    }

    return (ocrData?.text || '')
      .replace(/[|]/g, 'I')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  async function readTextAloud() {
    if (state.isReading) return;

    if (!state.stream) {
      await startCamera();
      if (!state.stream) return;
    }

    if (!state.isFrozen) {
      const ok = drawCroppedFrameToCanvas();
      if (!ok) {
        speak('A câmera ainda está carregando.');
        return;
      }
    }

    if (typeof window.Tesseract === 'undefined') {
      const msg = 'O leitor de texto ainda está carregando. Tente novamente em alguns segundos.';
      openReader(msg);
      speak(msg);
      return;
    }

    state.isReading = true;
    if (els.btnLer) els.btnLer.disabled = true;
    setStatus('LENDO...', 'busy');
    speak('Aguarde, estou lendo o texto.');

    try {
      const result = await window.Tesseract.recognize(els.canvas, 'por', {
        tessedit_pageseg_mode: '6',
        preserve_interword_spaces: '1',
        logger: (m) => {
          if (m && m.status === 'recognizing text' && typeof m.progress === 'number') {
            const pct = Math.round(m.progress * 100);
            setStatus(`LENDO ${pct}%`, 'busy');
          }
        }
      });

      const cleaned = extractOrderedLines(result?.data);
      const finalText =
        cleaned ||
        'Não consegui identificar letras nítidas. Aproxime a câmera, ligue a luz ou congele a imagem e tente de novo.';

      state.lastText = finalText;
      openReader(finalText);
      speak(finalText);
    } catch (_) {
      const errMsg = 'Não foi possível ler agora. Tente novamente com boa iluminação.';
      openReader(errMsg);
      speak(errMsg);
    } finally {
      state.isReading = false;
      if (els.btnLer) els.btnLer.disabled = false;
      updateZoomUI();
    }
  }

  function openReader(text) {
    if (!els.readerText || !els.readerOverlay) return;
    els.readerText.textContent = text;
    els.readerOverlay.hidden = false;
    if (els.btnFecharLeitor) els.btnFecharLeitor.focus();
  }

  function closeReader() {
    stopSpeech();
    if (els.readerOverlay) els.readerOverlay.hidden = true;
    if (els.btnLer) els.btnLer.focus();
  }

  function toggleSpeed() {
    state.slowSpeech = !state.slowSpeech;
    if (els.btnVelocidade) {
      els.btnVelocidade.classList.toggle('is-active', state.slowSpeech);
      els.btnVelocidade.textContent = state.slowSpeech ? '🐢 Devagar' : '⚡ Normal';
    }
    if (state.lastText) {
      speak(state.lastText);
    } else {
      speak(state.slowSpeech ? 'Velocidade devagar.' : 'Velocidade normal.');
    }
  }

  function stopCameraTracks() {
    if (state.stream) {
      state.stream.getTracks().forEach((t) => t.stop());
      state.stream = null;
      state.track = null;
      state.torchOn = false;
      if (els.btnLanterna) els.btnLanterna.setAttribute('aria-pressed', 'false');
      if (els.labelLanterna) els.labelLanterna.textContent = 'Luz';
    }
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg = 'Este navegador não suporta acesso à câmera.';
      setStatus('SEM CÂMERA', 'default');
      speak(msg);
      alert(msg);
      return;
    }

    stopCameraTracks();
    setStatus('ABRINDO...', 'busy');

    const constraintsList = [
      {
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      },
      {
        audio: false,
        video: { facingMode: 'environment' }
      },
      {
        audio: false,
        video: true
      }
    ];

    let stream = null;
    for (const constraints of constraintsList) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (stream) break;
      } catch (_) {
        // Tenta próximo fallback
      }
    }

    if (!stream) {
      setStatus('PERMISSÃO NEGADA', 'default');
      const msg =
        'Não foi possível abrir a câmera. Verifique se a permissão foi permitida nas configurações do celular.';
      speak(msg);
      alert(msg);
      return;
    }

    state.stream = stream;
    state.track = stream.getVideoTracks()[0] || null;
    state.isFrozen = false;

    if (els.canvas) els.canvas.hidden = true;
    if (els.video) {
      els.video.hidden = false;
      els.video.srcObject = stream;
      await els.video.play().catch(() => {});
    }

    if (els.btnCongelar) els.btnCongelar.setAttribute('aria-pressed', 'false');
    if (els.labelCongelar) els.labelCongelar.textContent = 'Congelar';
    if (els.welcome) els.welcome.hidden = true;

    updateZoomUI();
    speak('Câmera pronta. Use Mais e Menor para ampliar, ou Ouvir para ler em voz alta.');
  }

  function announceHelp() {
    const helpText =
      'Como usar o Lê Pra Mim: aponte a câmera para o texto. Toque em Mais ou Menor para ampliar. Toque em Congelar para travar a imagem. Toque em Cor para mudar o contraste. Toque em Luz para acender a lanterna. E toque em Ouvir para o celular ler em voz alta.';
    openReader(helpText);
    speak(helpText);
  }

  function setupPwaInstall() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      state.deferredInstallPrompt = event;
      if (els.btnInstalar) els.btnInstalar.hidden = false;
    });

    if (els.btnInstalar) {
      els.btnInstalar.addEventListener('click', async () => {
        if (!state.deferredInstallPrompt) return;
        state.deferredInstallPrompt.prompt();
        const { outcome } = await state.deferredInstallPrompt.userChoice;
        state.deferredInstallPrompt = null;
        els.btnInstalar.hidden = true;
        if (outcome === 'accepted') {
          speak('Aplicativo instalado na tela inicial.');
        }
      });
    }

    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      if (els.btnInstalar) els.btnInstalar.hidden = true;
    });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/lepramim/sw.js').catch(() => {});
      });
    }
  }

  function bindEvents() {
    if (els.btnIniciar) els.btnIniciar.addEventListener('click', startCamera);
    if (els.btnAjuda) els.btnAjuda.addEventListener('click', announceHelp);

    if (els.btnZoomMais) els.btnZoomMais.addEventListener('click', () => setZoom(state.zoom + ZOOM_STEP));
    if (els.btnZoomMenos) els.btnZoomMenos.addEventListener('click', () => setZoom(state.zoom - ZOOM_STEP));

    if (els.btnCongelar) els.btnCongelar.addEventListener('click', toggleFreeze);
    if (els.btnContraste) els.btnContraste.addEventListener('click', cycleContrast);
    if (els.btnLanterna) els.btnLanterna.addEventListener('click', toggleTorch);
    if (els.btnLer) els.btnLer.addEventListener('click', readTextAloud);

    if (els.btnFecharLeitor) els.btnFecharLeitor.addEventListener('click', closeReader);
    if (els.btnRepetirVoz) {
      els.btnRepetirVoz.addEventListener('click', () => {
        if (state.lastText) speak(state.lastText);
      });
    }
    if (els.btnPararVoz) els.btnPararVoz.addEventListener('click', stopSpeech);
    if (els.btnVelocidade) els.btnVelocidade.addEventListener('click', toggleSpeed);

    if (supportsSpeech() && typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', pickPortugueseVoice);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopSpeech();
      }
    });

    window.addEventListener('pagehide', () => {
      stopSpeech();
      stopCameraTracks();
    });
  }

  if (els.app) els.app.dataset.contrast = CONTRAST_MODES[0].id;
  if (els.btnVelocidade) els.btnVelocidade.classList.toggle('is-active', state.slowSpeech);
  updateZoomUI();
  setupPwaInstall();
  bindEvents();
})();
