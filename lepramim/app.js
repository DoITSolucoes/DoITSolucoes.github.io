(() => {
  'use strict';

  const ZOOM_MIN = 1;
  const ZOOM_MAX = 4;
  const ZOOM_STEP = 0.5;
  const OCR_LANG = 'por';

  // Ajuste aqui se alterar o inset de .scan-guide no CSS
  const GUIDE_INSET_X = 0.08;
  const GUIDE_INSET_Y = 0.16;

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
    deferredInstallPrompt: null,
    ocrWorker: null,
    ocrWorkerPromise: null,
    ocrQueue: Promise.resolve(),
    speechQueueId: 0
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
    state.speechQueueId += 1;
    if (supportsSpeech()) {
      window.speechSynthesis.cancel();
    }
  }

  function splitTextForSpeech(text, maxLen = 220) {
    const clean = (text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    if (clean.length <= maxLen) return [clean];

    const sentences = clean.split(/(?<=[.!?;\n])\s+/);
    const chunks = [];
    let current = '';

    for (const part of sentences) {
      if ((current + ' ' + part).trim().length <= maxLen) {
        current = (current + ' ' + part).trim();
      } else {
        if (current) chunks.push(current);
        if (part.length > maxLen) {
          for (let i = 0; i < part.length; i += maxLen) {
            chunks.push(part.slice(i, i + maxLen));
          }
          current = '';
        } else {
          current = part;
        }
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  function speak(text, { interrupt = true } = {}) {
    if (!supportsSpeech() || !text) return;
    if (interrupt) stopSpeech();

    const queueId = state.speechQueueId;
    const chunks = splitTextForSpeech(text);
    const voice = pickPortugueseVoice();
    const rate = state.slowSpeech ? 0.78 : 1.0;

    chunks.forEach((chunk, idx) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      if (voice) utterance.voice = voice;
      utterance.lang = 'pt-BR';
      utterance.rate = rate;
      utterance.pitch = 1.0;

      utterance.onerror = () => {
        if (idx === chunks.length - 1 && queueId === state.speechQueueId) {
          window.speechSynthesis.cancel();
        }
      };

      window.speechSynthesis.speak(utterance);
    });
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
    const viewer = video?.parentElement;
    if (!video || !canvas || !viewer) return false;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return false;

    const rect = viewer.getBoundingClientRect();
    const viewW = Math.max(1, rect.width);
    const viewH = Math.max(1, rect.height);
    const viewAspect = viewW / viewH;
    const videoAspect = vw / vh;

    // Equivalente exato ao object-fit: cover
    let baseW = vw;
    let baseH = vh;
    if (videoAspect > viewAspect) {
      baseW = vh * viewAspect;
    } else {
      baseH = vw / viewAspect;
    }

    // Equivalente exato ao transform: scale(zoom) centralizado
    const zoom = Math.max(ZOOM_MIN, state.zoom);
    const sw = Math.max(1, Math.round(baseW / zoom));
    const sh = Math.max(1, Math.round(baseH / zoom));
    const sx = Math.max(0, Math.round((vw - sw) / 2));
    const sy = Math.max(0, Math.round((vh - sh) / 2));

    // Recorte exato dentro da moldura guia (.scan-guide)
    const gx = sx + Math.round(sw * GUIDE_INSET_X);
    const gy = sy + Math.round(sh * GUIDE_INSET_Y);
    const gw = Math.max(1, Math.round(sw * (1 - GUIDE_INSET_X * 2)));
    const gh = Math.max(1, Math.round(sh * (1 - GUIDE_INSET_Y * 2)));

    const targetWidth = Math.min(1600, Math.max(960, Math.round(gw * 1.15)));
    const scale = targetWidth / gw;
    canvas.width = targetWidth;
    canvas.height = Math.max(1, Math.round(gh * scale));

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(video, gx, gy, gw, gh, 0, 0, canvas.width, canvas.height);
    return true;
  }

  function computeOtsuThreshold(gray, width, height) {
    const hist = new Int32Array(256);
    const total = width * height;
    for (let i = 0; i < total; i++) hist[gray[i]]++;

    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];

    let sumB = 0;
    let wB = 0;
    let maxVar = -1;
    let threshold = 142;

    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const betweenVar = wB * wF * (mB - mF) * (mB - mF);
      if (betweenVar > maxVar) {
        maxVar = betweenVar;
        threshold = t;
      }
    }

    return threshold;
  }

  function buildOcrVariantCanvas(sourceCanvas, { invert = false, bias = 6, border = 8 }) {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    const out = document.createElement('canvas');
    out.width = w + border * 2;
    out.height = h + border * 2;

    const ctx = out.getContext('2d', { willReadFrequently: true });
    if (!ctx) return sourceCanvas;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(sourceCanvas, border, border, w, h);

    const img = ctx.getImageData(0, 0, out.width, out.height);
    const data = img.data;
    const total = out.width * out.height;
    const gray = new Uint8ClampedArray(total);

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      let y = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      if (invert) y = 255 - y;
      gray[p] = y;
    }

    const otsu = computeOtsuThreshold(gray, out.width, out.height);
    // Viés positivo ajuda a apagar transparência do verso de bulas
    const cut = Math.min(230, Math.max(55, otsu + bias));

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const v = gray[p] >= cut ? 255 : 0;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
    }

    ctx.putImageData(img, 0, 0);
    return out;
  }

  function isNoiseLine(line) {
    const t = (line || '').trim();
    if (t.length < 3) return true;
    if (/^[^a-zA-ZÀ-ÿ0-9]+$/.test(t)) return true;

    const words = t.split(/\s+/);
    const weirdWords = words.filter((w) => {
      const clean = w.replace(/[^a-zA-ZÀ-ÿ]/g, '');
      return clean.length >= 5 && !/[aeiouáéíóúâêôãõ]/i.test(clean);
    });
    if (weirdWords.length > 0 && weirdWords.length >= words.length * 0.5) return true;

    const alphaNum = (t.match(/[a-zA-ZÀ-ÿ0-9]/g) || []).length;
    return alphaNum / t.length < 0.55;
  }

  function computeMedian(values) {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  }

  function extractOrderedLines(ocrData) {
    const rawLines = Array.isArray(ocrData?.lines) ? ocrData.lines : [];

    if (rawLines.length > 0) {
      const parsed = rawLines
        .map((line) => {
          const bbox = line.bbox || {};
          const h = Math.max(1, (bbox.y1 ?? 0) - (bbox.y0 ?? 0));
          const text = (line.text || '')
            .replace(/[|]/g, 'I')
            .replace(/[~`^_=<>\\]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          return {
            text,
            y0: bbox.y0 ?? 0,
            h,
            conf: typeof line.confidence === 'number' ? line.confidence : 50
          };
        })
        .filter((l) => l.text.length > 0);

      const heights = parsed.map((l) => l.h);
      const medianH = computeMedian(heights);

      const ordered = parsed
        .filter((l) => {
          // Descarta linhas fantasma muito finas (sangramento do verso de bulas)
          if (medianH > 0 && l.h < medianH * 0.45) return false;
          if (l.conf < 44) return false;
          return !isNoiseLine(l.text);
        })
        .sort((a, b) => a.y0 - b.y0)
        .map((l) => l.text);

      if (ordered.length > 0) return ordered.join('\n');
    }

    return (ocrData?.text || '')
      .replace(/[|]/g, 'I')
      .replace(/[~`^_=<>\\]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  function scoreCandidate(text, confidence) {
    const clean = (text || '').trim();
    if (!clean) return -999;

    const letters = (clean.match(/[a-zA-ZÀ-ÿ0-9]/g) || []).length;
    const words = clean.split(/\s+/).filter((w) => /[a-zA-ZÀ-ÿ0-9]{2,}/.test(w)).length;
    const conf = typeof confidence === 'number' ? confidence : 50;
    const weird = (clean.match(/[~`^_=<>\\|]/g) || []).length;

    return conf * 1.4 + letters * 0.45 + words * 6 - weird * 18;
  }

  async function ensureOcrWorker(onProgress) {
    if (typeof window.Tesseract === 'undefined') {
      throw new Error('Tesseract não carregado');
    }

    if (state.ocrWorker) return state.ocrWorker;

    if (!state.ocrWorkerPromise) {
      state.ocrWorkerPromise = (async () => {
        const worker = await window.Tesseract.createWorker(OCR_LANG, 1, {
          logger: (m) => {
            if (typeof onProgress === 'function') onProgress(m);
          }
        });
        state.ocrWorker = worker;
        return worker;
      })().catch((err) => {
        state.ocrWorkerPromise = null;
        throw err;
      });
    }

    return state.ocrWorkerPromise;
  }

  async function recognizeWithBestVariant(sourceCanvas, isInvertedContrast) {
    const variants = [
      { psm: '6', invert: isInvertedContrast, bias: 14, border: 8 },
      { psm: '6', invert: isInvertedContrast, bias: 2, border: 8 }
    ];

    let best = { text: '', score: -999 };
    let worker = null;

    try {
      worker = await ensureOcrWorker((m) => {
        if (m && m.status === 'recognizing text' && typeof m.progress === 'number') {
          setStatus(`LENDO ${Math.round(m.progress * 100)}%`, 'busy');
        }
      });
    } catch (_) {
      worker = null;
    }

    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      setStatus(`LENDO ${i + 1}/${variants.length}`, 'busy');
      const variantCanvas = buildOcrVariantCanvas(sourceCanvas, v);

      let data = null;
      if (worker && typeof worker.setParameters === 'function') {
        await worker.setParameters({
          tessedit_pageseg_mode: v.psm,
          preserve_interword_spaces: '1'
        });
        const res = await worker.recognize(variantCanvas);
        data = res?.data;
      } else {
        const res = await window.Tesseract.recognize(variantCanvas, OCR_LANG, {
          tessedit_pageseg_mode: v.psm,
          preserve_interword_spaces: '1'
        });
        data = res?.data;
      }

      const text = extractOrderedLines(data);
      const score = scoreCandidate(text, data?.confidence);
      if (score > best.score) {
        best = { text, score };
      }

      if (i === 0 && (data?.confidence ?? 0) >= 75 && text.length >= 40) {
        break;
      }
    }

    return best.text;
  }

  function enqueueOcr(fn) {
    const next = state.ocrQueue.then(fn, fn);
    state.ocrQueue = next.catch(() => {});
    return next;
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
    if (els.app) els.app.classList.add('is-reading');
    if (els.btnLer) els.btnLer.disabled = true;
    setStatus('LENDO...', 'busy');
    speak('Aguarde, estou lendo o texto.');

    try {
      const cleaned = await enqueueOcr(() =>
        recognizeWithBestVariant(els.canvas, state.contrastIndex === 3)
      );

      const finalText =
        cleaned ||
        'Não consegui identificar letras nítidas. Coloque uma folha branca atrás da bula, ligue a luz e congele antes de ouvir.';

      state.lastText = finalText;
      openReader(finalText);
      speak(finalText);
    } catch (_) {
      const errMsg = 'Não foi possível ler agora. Tente novamente com boa iluminação.';
      openReader(errMsg);
      speak(errMsg);
    } finally {
      state.isReading = false;
      if (els.app) els.app.classList.remove('is-reading');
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

    if (state.track && typeof state.track.applyConstraints === 'function') {
      state.track
        .applyConstraints({ advanced: [{ focusMode: 'continuous' }] })
        .catch(() => {});
    }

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
        navigator.serviceWorker.register('./sw.js').catch(() => {});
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
      if (state.ocrWorker && typeof state.ocrWorker.terminate === 'function') {
        state.ocrWorker.terminate().catch(() => {});
        state.ocrWorker = null;
        state.ocrWorkerPromise = null;
      }
    });
  }

  if (els.app) els.app.dataset.contrast = CONTRAST_MODES[0].id;
  if (els.btnVelocidade) els.btnVelocidade.classList.toggle('is-active', state.slowSpeech);
  updateZoomUI();
  setupPwaInstall();
  bindEvents();
})();
