/* ==========================================================================
   VozCalma — Lógica Principal (CAA, Rotina Visual, Voz Nativa e Modo Calma)
   Autor: Do I.T - Soluções em Software
   ========================================================================== */

(() => {
  'use strict';

    const STORAGE_KEYS = {
        cards: 'vozcalma_cards_v2',
        routine: 'vozcalma_routine_v2'
    };

    const DEFAULT_CARDS = [
    // Necessidades (12)
    { id: 'c1', label: 'Água', emoji: '💧', category: 'necessidades' },
    { id: 'c2', label: 'Banheiro', emoji: '🚻', category: 'necessidades' },
    { id: 'c3', label: 'Fome', emoji: '🍽️', category: 'necessidades' },
    { id: 'c4', label: 'Dor', emoji: '🩹', category: 'necessidades' },
    { id: 'c13', label: 'Lanche', emoji: '🍎', category: 'necessidades' },
    { id: 'c14', label: 'Suco', emoji: '🧃', category: 'necessidades' },
    { id: 'c15', label: 'Remédio', emoji: '💊', category: 'necessidades' },
    { id: 'c16', label: 'Frio', emoji: '🥶', category: 'necessidades' },
    { id: 'c17', label: 'Calor', emoji: '🥵', category: 'necessidades' },
    { id: 'c18', label: 'Sono', emoji: '🥱', category: 'necessidades' },
    { id: 'c19', label: 'Limpar', emoji: '🧻', category: 'necessidades' },
    { id: 'c20', label: 'Casa', emoji: '🏠', category: 'necessidades' },

    // Emoções (11)
    { id: 'c5', label: 'Feliz', emoji: '😊', category: 'emocoes' },
    { id: 'c6', label: 'Ansioso', emoji: '😟', category: 'emocoes' },
    { id: 'c7', label: 'Cansado', emoji: '😴', category: 'emocoes' },
    { id: 'c21', label: 'Triste', emoji: '😢', category: 'emocoes' },
    { id: 'c22', label: 'Bravo', emoji: '😠', category: 'emocoes' },
    { id: 'c23', label: 'Com medo', emoji: '😨', category: 'emocoes' },
    { id: 'c24', label: 'Calmo', emoji: '😌', category: 'emocoes' },
    { id: 'c25', label: 'Confuso', emoji: '😕', category: 'emocoes' },
    { id: 'c26', label: 'Frustrado', emoji: '😫', category: 'emocoes' },
    { id: 'c27', label: 'Animado', emoji: '🤩', category: 'emocoes' },
    { id: 'c28', label: 'Saudade', emoji: '💙', category: 'emocoes' },

    // Ações (11)
    { id: 'c8', label: 'Ajuda', emoji: '🙋', category: 'acoes' },
    { id: 'c9', label: 'Esperar', emoji: '⏳', category: 'acoes' },
    { id: 'c10', label: 'Terminar', emoji: '✅', category: 'acoes' },
    { id: 'c29', label: 'Sim', emoji: '👍', category: 'acoes' },
    { id: 'c30', label: 'Não', emoji: '👎', category: 'acoes' },
    { id: 'c31', label: 'Mais', emoji: '➕', category: 'acoes' },
    { id: 'c32', label: 'Parar', emoji: '✋', category: 'acoes' },
    { id: 'c33', label: 'Ir embora', emoji: '🚶', category: 'acoes' },
    { id: 'c34', label: 'Brincar', emoji: '🧩', category: 'acoes' },
    { id: 'c35', label: 'Conversar', emoji: '💬', category: 'acoes' },
    { id: 'c36', label: 'Mostrar', emoji: '👉', category: 'acoes' },

    // Sensorial (10)
    { id: 'c11', label: 'Alto demais', emoji: '🔇', category: 'sensorial' },
    { id: 'c12', label: 'Pausa', emoji: '🌿', category: 'sensorial' },
    { id: 'c37', label: 'Luz forte', emoji: '😎', category: 'sensorial' },
    { id: 'c38', label: 'Não me toque', emoji: '🚫', category: 'sensorial' },
    { id: 'c39', label: 'Abraço', emoji: '🤗', category: 'sensorial' },
    { id: 'c40', label: 'Fone', emoji: '🎧', category: 'sensorial' },
    { id: 'c41', label: 'Cheiro forte', emoji: '👃', category: 'sensorial' },
    { id: 'c42', label: 'Roupa incomoda', emoji: '👕', category: 'sensorial' },
    { id: 'c43', label: 'Muito perto', emoji: '↔️', category: 'sensorial' },
    { id: 'c44', label: 'Quero silêncio', emoji: '🤫', category: 'sensorial' }
  ];

    const DEFAULT_ROUTINE = [
    // Manhã
    { id: 'r1', label: 'Acordar e tomar café', emoji: '☀️', done: false },
    { id: 'r2', label: 'Escovar os dentes', emoji: '🪥', done: false },
    { id: 'r3', label: 'Trocar de roupa', emoji: '👕', done: false },
    { id: 'r4', label: 'Separar mochila e fone', emoji: '🎒', done: false },

    // Escola / Atividades
    { id: 'r5', label: 'Atividade / Escola', emoji: '📚', done: false },
    { id: 'r6', label: 'Lanche e água', emoji: '🍎', done: false },
    { id: 'r7', label: 'Pausa sensorial', emoji: '🌿', done: false },

    // Tarde
    { id: 'r8', label: 'Almoço e descanso', emoji: '🍲', done: false },
    { id: 'r9', label: 'Lição ou terapia', emoji: '🧩', done: false },
    { id: 'r10', label: 'Brincar livre', emoji: '🧸', done: false },

    // Noite
    { id: 'r11', label: 'Jantar', emoji: '🥗', done: false },
    { id: 'r12', label: 'Banho', emoji: '🚿', done: false },
    { id: 'r13', label: 'Pijama e escovar os dentes', emoji: '🌙', done: false },
    { id: 'r14', label: 'História ou Modo Calma', emoji: '📖', done: false },
    { id: 'r15', label: 'Dormir', emoji: '😴', done: false }
  ];

  // Estado da aplicação
  let cards = loadStorage(STORAGE_KEYS.cards, DEFAULT_CARDS);
  let routine = loadStorage(STORAGE_KEYS.routine, DEFAULT_ROUTINE);
  let selectedSentence = [];
  let activeCategory = 'todos';
  let breathTimerId = null;

  // Referências DOM
  const dom = {
    gradeCartoes: document.getElementById('grade-cartoes'),
    fraseDisplay: document.getElementById('frase-display'),
    btnFalar: document.getElementById('btn-falar'),
    btnLimparFrase: document.getElementById('btn-limpar-frase'),
    categoryChips: Array.from(document.querySelectorAll('.chip')),
    formNovoCartao: document.getElementById('form-novo-cartao'),
    novoTexto: document.getElementById('novo-texto'),
    novoEmoji: document.getElementById('novo-emoji'),
    novaCategoria: document.getElementById('nova-categoria'),

    tabCaa: document.getElementById('tab-caa'),
    tabRotina: document.getElementById('tab-rotina'),
    painelCaa: document.getElementById('painel-caa'),
    painelRotina: document.getElementById('painel-rotina'),

    listaRotina: document.getElementById('lista-rotina'),
    formNovaTarefa: document.getElementById('form-nova-tarefa'),
    novaTarefaTexto: document.getElementById('nova-tarefa-texto'),
    novaTarefaEmoji: document.getElementById('nova-tarefa-emoji'),
    btnResetarRotina: document.getElementById('btn-resetar-rotina'),

    btnModoCalma: document.getElementById('btn-modo-calma'),
    overlayCalma: document.getElementById('overlay-calma'),
    btnSairCalma: document.getElementById('btn-sair-calma'),
    calmaInstrucao: document.getElementById('calma-instrucao')
  };

  /* ========================================================================
     Persistência segura (localStorage)
     ======================================================================== */
  function loadStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return structuredCloneSafe(fallback);
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length ? parsed : structuredCloneSafe(fallback);
    } catch {
      return structuredCloneSafe(fallback);
    }
  }

  function saveStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignora falhas de cota ou modo privado restrito
    }
  }

  function structuredCloneSafe(data) {
    return JSON.parse(JSON.stringify(data));
  }

  /* ========================================================================
     Síntese de Voz Nativa (Web Speech API)
     ======================================================================== */
  function speakText(text) {
    if (!text || !('speechSynthesis' in window)) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-BR';
    utterance.rate = 0.95;
    utterance.pitch = 1;

    const voices = window.speechSynthesis.getVoices();
    const ptVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('pt'));
    if (ptVoice) utterance.voice = ptVoice;

    window.speechSynthesis.speak(utterance);
  }

  /* ========================================================================
     Comunicação Alternativa (CAA)
     ======================================================================== */
  function renderCards() {
    const filtered = activeCategory === 'todos'
      ? cards
      : cards.filter((card) => card.category === activeCategory);

    const fragment = document.createDocumentFragment();

    filtered.forEach((card) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'caa-card';
      button.dataset.category = card.category;
      button.setAttribute('aria-label', `${card.label}, categoria ${card.category}`);

      const emojiSpan = document.createElement('span');
      emojiSpan.className = 'caa-emoji';
      emojiSpan.setAttribute('aria-hidden', 'true');
      emojiSpan.textContent = card.emoji;

      const labelSpan = document.createElement('span');
      labelSpan.className = 'caa-label';
      labelSpan.textContent = card.label;

      button.append(emojiSpan, labelSpan);
      button.addEventListener('click', () => {
        selectedSentence.push(card);
        renderSentence();
        speakText(card.label);
      });

      fragment.appendChild(button);
    });

    dom.gradeCartoes.replaceChildren(fragment);
  }

  function renderSentence() {
    if (!selectedSentence.length) {
      const placeholder = document.createElement('span');
      placeholder.className = 'placeholder-text';
      placeholder.textContent = 'Toque nos cartões abaixo para montar uma frase...';
      dom.fraseDisplay.replaceChildren(placeholder);
      return;
    }

    const fragment = document.createDocumentFragment();
    selectedSentence.forEach((item, index) => {
      const token = document.createElement('button');
      token.type = 'button';
      token.className = 'sentence-token';
      token.title = 'Remover palavra';
      token.setAttribute('aria-label', `Remover ${item.label} da frase`);
      token.textContent = `${item.emoji} ${item.label}`;
      token.addEventListener('click', () => {
        selectedSentence.splice(index, 1);
        renderSentence();
      });
      fragment.appendChild(token);
    });

    dom.fraseDisplay.replaceChildren(fragment);
  }

  function handleNewCard(event) {
    event.preventDefault();
    const label = dom.novoTexto.value.trim();
    const emoji = dom.novoEmoji.value.trim() || '⭐';
    const category = dom.novaCategoria.value;

    if (!label) return;

    const newCard = {
      id: `custom_${Date.now()}`,
      label,
      emoji,
      category
    };

    cards.push(newCard);
    saveStorage(STORAGE_KEYS.cards, cards);

    activeCategory = 'todos';
    updateCategoryChips();
    renderCards();

    dom.formNovoCartao.reset();
    dom.novoEmoji.value = '⭐';
  }

  function updateCategoryChips() {
    dom.categoryChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.category === activeCategory);
    });
  }

  /* ========================================================================
     Rotina Visual
     ======================================================================== */
  function renderRoutine() {
    const fragment = document.createDocumentFragment();

    routine.forEach((task) => {
      const li = document.createElement('li');
      li.className = `rotina-item${task.done ? ' done' : ''}`;
      li.tabIndex = 0;
      li.setAttribute('role', 'checkbox');
      li.setAttribute('aria-checked', String(task.done));

      const left = document.createElement('span');
      left.className = 'rotina-item-left';

      const emoji = document.createElement('span');
      emoji.setAttribute('aria-hidden', 'true');
      emoji.textContent = task.emoji;

      const text = document.createElement('span');
      text.textContent = task.label;

      const status = document.createElement('span');
      status.textContent = task.done ? '✓ Feito' : 'Pendente';

      left.append(emoji, text);
      li.append(left, status);

      const toggleTask = () => {
        task.done = !task.done;
        saveStorage(STORAGE_KEYS.routine, routine);
        renderRoutine();
      };

      li.addEventListener('click', toggleTask);
      li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleTask();
        }
      });

      fragment.appendChild(li);
    });

    dom.listaRotina.replaceChildren(fragment);
  }

  function handleNewTask(event) {
    event.preventDefault();
    const label = dom.novaTarefaTexto.value.trim();
    const emoji = dom.novaTarefaEmoji.value.trim() || '✅';
    if (!label) return;

    routine.push({
      id: `task_${Date.now()}`,
      label,
      emoji,
      done: false
    });

    saveStorage(STORAGE_KEYS.routine, routine);
    renderRoutine();
    dom.formNovaTarefa.reset();
    dom.novaTarefaEmoji.value = '✅';
  }

  /* ========================================================================
     Abas e Modo Calma
     ======================================================================== */
  function switchTab(target) {
    const isCaa = target === 'caa';

    dom.tabCaa.classList.toggle('active', isCaa);
    dom.tabRotina.classList.toggle('active', !isCaa);

    dom.tabCaa.setAttribute('aria-selected', String(isCaa));
    dom.tabRotina.setAttribute('aria-selected', String(!isCaa));

    dom.painelCaa.hidden = !isCaa;
    dom.painelRotina.hidden = isCaa;

    dom.painelCaa.classList.toggle('active', isCaa);
    dom.painelRotina.classList.toggle('active', !isCaa);
  }

  function openCalmMode() {
    window.speechSynthesis?.cancel();
    dom.overlayCalma.hidden = false;
    dom.btnSairCalma.focus();

    let inhale = true;
    const updateBreathLabel = () => {
      dom.calmaInstrucao.textContent = inhale
        ? 'Inspire devagar pelo nariz...'
        : 'Expire suavemente pela boca...';
      inhale = !inhale;
    };

    updateBreathLabel();
    breathTimerId = window.setInterval(updateBreathLabel, 4000);
  }

  function closeCalmMode() {
    dom.overlayCalma.hidden = true;
    if (breathTimerId) {
      window.clearInterval(breathTimerId);
      breathTimerId = null;
    }
    dom.btnModoCalma.focus();
  }

  /* ========================================================================
     Inicialização e Eventos
     ======================================================================== */
  function bindEvents() {
    dom.tabCaa.addEventListener('click', () => switchTab('caa'));
    dom.tabRotina.addEventListener('click', () => switchTab('rotina'));

    dom.btnFalar.addEventListener('click', () => {
      const sentenceText = selectedSentence.map((item) => item.label).join(' ');
      speakText(sentenceText);
    });

    dom.btnLimparFrase.addEventListener('click', () => {
      selectedSentence = [];
      renderSentence();
    });

    dom.categoryChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        activeCategory = chip.dataset.category;
        updateCategoryChips();
        renderCards();
      });
    });

    dom.formNovoCartao.addEventListener('submit', handleNewCard);
    dom.formNovaTarefa.addEventListener('submit', handleNewTask);

    dom.btnResetarRotina.addEventListener('click', () => {
      routine = routine.map((task) => ({ ...task, done: false }));
      saveStorage(STORAGE_KEYS.routine, routine);
      renderRoutine();
    });

    dom.btnModoCalma.addEventListener('click', openCalmMode);
    dom.btnSairCalma.addEventListener('click', closeCalmMode);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !dom.overlayCalma.hidden) {
        closeCalmMode();
      }
    });

    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => {};
    }
  }

  function init() {
    renderCards();
    renderSentence();
    renderRoutine();
    bindEvents();
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker
                .register('/vozcalma/sw.js', { scope: '/vozcalma/' })
                .catch(() => {
               // Falha silenciosa em ambientes locais sem HTTPS
            });
         });
     }
  }

  init();
})();
