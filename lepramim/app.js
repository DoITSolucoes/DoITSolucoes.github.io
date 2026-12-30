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
    lastText: ''
  };

  function supportsSpeech() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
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
    els.statusBadge.textContent = text;
    els.statusBadge.classList.toggle('is-busy', mode === 'busy');
    els.statusBadge.classList.toggle('is-frozen', mode === 'frozen');
  }

  function updateZoomUI() {
    document.documentElement.style.setProperty('--zoom-scale', String(state.zoom));
    const label = state.isFrozen ? `CONGELADO · ${state.zoom.toFixed(1)}x` : `ZOOM ${state.zoom.toFixed(1)}x`;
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
    els.app.dataset.contrast = mode.id;
    els.labelContraste.textContent = mode.label;
    speak(mode.spoken);
  }

  function drawCroppedFrameToCanvas() {
    const video = els.video;
    const canvas = els.canvas;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return false;

    // Recorta a área central correspondente ao zoom visual para melhorar a precisão do OCR
    const cropRatio = 1 / state.zoom;
    const sw = Math.max(1, Math.round(vw * cropRatio));
    const sh = Math.max(1, Math.round(vh * cropRatio));
    const sx = Math.round((vw - sw) / 2);
    const sy = Math.round((vh - sh) / 2);

    // Limita largura máxima para manter desempenho em celulares modestos
    const targetWidth = Math.min(1600, sw);
    const scale = targetWidth / sw;
    canvas.width = targetWidth;
    canvas.height = Math.max(1, Math.round(sh * scale));

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;

    if (state.contrastIndex === 1) {
      ctx.filter = 'grayscale(100%) contrast(190%)';
    } else if (state.contrastIndex === 3) {
      ctx.filter = 'invert(100%) contrast(125%)';
    } else {
      ctx.filter = 'none';
    }

    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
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
      els.canvas.hidden = false;
      els.video.hidden = true;
      els.btnCongelar.setAttribute('aria-pressed', 'true');
      els.labelCongelar.textContent = 'Soltar';
      updateZoomUI();
      speak('Imagem congelada.');
    } else {
      state.isFrozen = false;
      els.canvas.hidden = true;
      els.video.hidden = false;
      els.btnCongelar.setAttribute('aria-pressed', 'false');
      els.labelCongelar.textContent = 'Congelar';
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
      els.btnLanterna.setAttribute('aria-pressed', String(nextState));
      els.labelLanterna.textContent = nextState ? 'Apagar' : 'Luz';
      speak(nextState ? 'Lanterna ligada.' : 'Lanterna desligada.');
    } catch (_) {
      speak('Não foi possível alterar a lanterna.');
    }
  }

  function cleanOcrText(raw) {
    return (raw || '')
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
    els.btnLer.disabled = true;
    setStatus('LENDO...', 'busy');
    speak('Aguarde, estou lendo o texto.');

    try {
      const result = await window.Tesseract.recognize(els.canvas, 'por', {
        logger: (m) => {
          if (m && m.status === 'recognizing text' && typeof m.progress === 'number') {
            const pct = Math.round(m.progress * 100);
            setStatus(`LENDO ${pct}%`, 'busy');
          }
        }
      });

      const cleaned = cleanOcrText(result?.data?.text);
      const finalText = cleaned || 'Não consegui identificar letras nítidas. Aproxime a câmera, ligue a luz ou congele a imagem e tente de novo.';

      state.lastText = finalText;
      openReader(finalText);
      speak(finalText);
    } catch (_) {
      const errMsg = 'Não foi possível ler agora. Tente novamente com boa iluminação.';
      openReader(errMsg);
      speak(errMsg);
    } finally {
      state.isReading = false;
      els.btnLer.disabled = false;
      updateZoomUI();
    }
  }

  function openReader(text) {
    els.readerText.textContent = text;
    els.readerOverlay.hidden = false;
    els.btnFecharLeitor.focus();
  }

  function closeReader() {
    stopSpeech();
    els.readerOverlay.hidden = true;
    els.btnLer.focus();
  }

  function toggleSpeed() {
    state.slowSpeech = !state.slowSpeech;
    els.btnVelocidade.classList.toggle('is-active', state.slowSpeech);
    els.btnVelocidade.textContent = state.slowSpeech ? '🐢 Devagar' : '⚡ Normal';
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
      els.btnLanterna.setAttribute('aria-pressed', 'false');
      els.labelLanterna.textContent = 'Luz';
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
      const msg = 'Não foi possível abrir a câmera. Verifique se a permissão foi permitida nas configurações do celular.';
      speak(msg);
      alert(msg);
      return;
    }

    state.stream = stream;
    state.track = stream.getVideoTracks()[0] || null;
    state.isFrozen = false;
    els.canvas.hidden = true;
    els.video.hidden = false;
    els.btnCongelar.setAttribute('aria-pressed', 'false');
    els.labelCongelar.textContent = 'Congelar';

    els.video.srcObject = stream;
    await els.video.play().catch(() => {});

    els.welcome.hidden = true;
    updateZoomUI();
    speak('Câmera pronta. Use Mais e Menor para ampliar, ou Ouvir para ler em voz alta.');
  }

  function announceHelp() {
    const helpText =
      'Como usar o Lê Pra Mim: aponte a câmera para o texto. Toque em Mais ou Menor para ampliar. Toque em Congelar para travar a imagem. Toque em Cor para mudar o contraste. Toque em Luz para acender a lanterna. E toque em Ouvir para o celular ler em voz alta.';
    openReader(helpText);
    speak(helpText);
  }

  let deferredInstallPrompt = null;
const btnInstalar = document.getElementById('btn-instalar');

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  if (btnInstalar) btnInstalar.hidden = false;
});

if (btnInstalar) {
  btnInstalar.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    btnInstalar.hidden = true;
    if (outcome === 'accepted') {
      speak('Aplicativo instalado na tela inicial.');
    }
  });
}

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  if (btnInstalar) btnInstalar.hidden = true;
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/lepramim/sw.js').catch(() => {});
  });
}

  function bindEvents() {
    els.btnIniciar.addEventListener('click', startCamera);
    els.btnAjuda.addEventListener('click', announceHelp);

    els.btnZoomMais.addEventListener('click', () => setZoom(state.zoom + ZOOM_STEP));
    els.btnZoomMenos.addEventListener('click', () => setZoom(state.zoom - ZOOM_STEP));

    els.btnCongelar.addEventListener('click', toggleFreeze);
    els.btnContraste.addEventListener('click', cycleContrast);
    els.btnLanterna.addEventListener('click', toggleTorch);
    els.btnLer.addEventListener('click', readTextAloud);

    els.btnFecharLeitor.addEventListener('click', closeReader);
    els.btnRepetirVoz.addEventListener('click', () => {
      if (state.lastText) speak(state.lastText);
    });
    els.btnPararVoz.addEventListener('click', stopSpeech);
    els.btnVelocidade.addEventListener('click', toggleSpeed);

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

  els.app.dataset.contrast = CONTRAST_MODES[0].id;
  els.btnVelocidade.classList.toggle('is-active', state.slowSpeech);
  updateZoomUI();
  bindEvents();
})();
