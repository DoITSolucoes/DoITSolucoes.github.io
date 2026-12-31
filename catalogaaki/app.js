(() => {
  'use strict';

  const STORAGE_KEY = 'catalogaaki_v1_state';
  const MAX_IMG_WIDTH = 900;
  const IMG_QUALITY = 0.82;

  const defaultState = {
    store: {
      name: '',
      subtitle: '',
      phone: '',
      instagram: '',
      theme: 'obsidian',
      logo: '',
      cols: '2'
    },
    items: []
  };

  let state = loadState();
  let deferredInstallPrompt = null;
  let toastTimer = null;
  let isPrinting = false;

  // Referências do DOM
  const els = {
    storeName: document.getElementById('store-name'),
    storeSubtitle: document.getElementById('store-subtitle'),
    storePhone: document.getElementById('store-phone'),
    storeInstagram: document.getElementById('store-instagram'),
    storeTheme: document.getElementById('store-theme'),
    storeLogo: document.getElementById('store-logo'),
    btnRemoveLogo: document.getElementById('btn-remove-logo'),
    layoutSelect: document.getElementById('layout-select'),

    itemForm: document.getElementById('item-form'),
    editingId: document.getElementById('editing-id'),
    itemName: document.getElementById('item-name'),
    itemPrice: document.getElementById('item-price'),
    itemCategory: document.getElementById('item-category'),
    itemDescription: document.getElementById('item-description'),
    itemImage: document.getElementById('item-image'),
    btnSaveItem: document.getElementById('btn-save-item'),
    btnCancelEdit: document.getElementById('btn-cancel-edit'),

    editorItemsList: document.getElementById('editor-items-list'),
    emptyEditorMsg: document.getElementById('empty-editor-msg'),
    itemsCount: document.getElementById('items-count'),
    btnClearAll: document.getElementById('btn-clear-all'),

    catalogDoc: document.getElementById('catalog-document'),
    previewLogo: document.getElementById('preview-logo'),
    previewStoreName: document.getElementById('preview-store-name'),
    previewStoreSubtitle: document.getElementById('preview-store-subtitle'),
    previewStorePhone: document.getElementById('preview-store-phone'),
    previewStoreInstagram: document.getElementById('preview-store-instagram'),
    previewFooterStore: document.getElementById('preview-footer-store'),
    catalogGrid: document.getElementById('catalog-grid'),
    catalogEmptyState: document.getElementById('catalog-empty-state'),

    btnExportPdf: document.getElementById('btn-export-pdf'),
    btnInstall: document.getElementById('btn-install'),
    toast: document.getElementById('toast')
  };

  function cloneDefaultState() {
    if (typeof structuredClone === 'function') {
      return structuredClone(defaultState);
    }
    return JSON.parse(JSON.stringify(defaultState));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefaultState();
      const parsed = JSON.parse(raw);
      return {
        store: { ...defaultState.store, ...(parsed.store || {}) },
        items: Array.isArray(parsed.items) ? parsed.items : []
      };
    } catch {
      return cloneDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('Limite de armazenamento local atingido. Remova fotos grandes para continuar salvando.');
    }
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 3200);
  }

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Erro ao ler imagem.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Formato de imagem inválido.'));
        img.onload = () => {
          const scale = Math.min(1, MAX_IMG_WIDTH / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', IMG_QUALITY));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function formatPrice(value) {
    const raw = (value || '').trim();
    if (!raw) return '';
    if (/^[\d.,]+$/.test(raw)) {
      return `R$ ${raw}`;
    }
    return raw;
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function syncStoreInputs() {
    els.storeName.value = state.store.name;
    els.storeSubtitle.value = state.store.subtitle;
    els.storePhone.value = state.store.phone;
    els.storeInstagram.value = state.store.instagram;
    els.storeTheme.value = state.store.theme;
    els.layoutSelect.value = state.store.cols;
    els.btnRemoveLogo.hidden = !state.store.logo;
  }

  function renderCatalogPreview() {
    const { name, subtitle, phone, instagram, theme, logo, cols } = state.store;

    els.catalogDoc.className = `catalog-sheet theme-${theme} cols-${cols}`;
    if (isPrinting) {
      els.catalogDoc.classList.add('is-printing');
    }

    els.previewStoreName.textContent = name.trim() || 'Sua Loja Aqui';
    els.previewStoreSubtitle.textContent = subtitle.trim() || 'Catálogo de Produtos e Serviços';
    els.previewFooterStore.textContent = name.trim()
      ? `${name.trim()} — Catálogo atualizado`
      : 'Catálogo atualizado';

    if (logo) {
      els.previewLogo.src = logo;
      els.previewLogo.hidden = false;
    } else {
      els.previewLogo.hidden = true;
      els.previewLogo.removeAttribute('src');
    }

    if (phone.trim()) {
      els.previewStorePhone.textContent = `WhatsApp: ${phone.trim()}`;
      els.previewStorePhone.hidden = false;
    } else {
      els.previewStorePhone.hidden = true;
    }

    if (instagram.trim()) {
      els.previewStoreInstagram.textContent = instagram.trim();
      els.previewStoreInstagram.hidden = false;
    } else {
      els.previewStoreInstagram.hidden = true;
    }

    const hasItems = state.items.length > 0;
    els.catalogEmptyState.hidden = hasItems;
    els.catalogGrid.innerHTML = '';

    state.items.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'product-card';

      const mediaHtml = item.image
        ? `<div class="product-media"><img src="${item.image}" alt="${escapeHtml(item.name)}" loading="eager" decoding="sync"></div>`
        : '';

      const categoryHtml = item.category
        ? `<span class="product-category">${escapeHtml(item.category)}</span>`
        : '';

      const descHtml = item.description
        ? `<p class="product-desc">${escapeHtml(item.description)}</p>`
        : '';

      const priceText = formatPrice(item.price);
      const priceHtml = priceText
        ? `<div class="product-price">${escapeHtml(priceText)}</div>`
        : '';

      card.innerHTML = `
        ${mediaHtml}
        <div class="product-body">
          ${categoryHtml}
          <h3 class="product-title">${escapeHtml(item.name)}</h3>
          ${descHtml}
          ${priceHtml}
        </div>
      `;

      els.catalogGrid.appendChild(card);
    });
  }

  function renderEditorList() {
    els.itemsCount.textContent = String(state.items.length);
    els.emptyEditorMsg.hidden = state.items.length > 0;
    els.editorItemsList.innerHTML = '';

    state.items.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'editor-item';

      const metaParts = [];
      if (item.category) metaParts.push(item.category);
      if (item.price) metaParts.push(formatPrice(item.price));

      li.innerHTML = `
        <div class="editor-item-info">
          <div class="editor-item-title">${escapeHtml(item.name)}</div>
          <div class="editor-item-meta">${escapeHtml(metaParts.join(' • ') || 'Sem preço/categoria')}</div>
        </div>
        <div class="editor-item-actions">
          <button type="button" class="icon-btn" data-action="edit" data-id="${item.id}" aria-label="Editar ${escapeHtml(item.name)}">Editar</button>
          <button type="button" class="icon-btn danger" data-action="delete" data-id="${item.id}" aria-label="Excluir ${escapeHtml(item.name)}">Excluir</button>
        </div>
      `;

      els.editorItemsList.appendChild(li);
    });
  }

  function renderAll() {
    renderEditorList();
    renderCatalogPreview();
  }

  function resetItemForm() {
    els.itemForm.reset();
    els.editingId.value = '';
    els.btnSaveItem.textContent = 'Adicionar ao catálogo';
    els.btnCancelEdit.hidden = true;
  }

  // Eventos da loja
  const storeFieldBindings = [
    ['storeName', 'name'],
    ['storeSubtitle', 'subtitle'],
    ['storePhone', 'phone'],
    ['storeInstagram', 'instagram'],
    ['storeTheme', 'theme'],
    ['layoutSelect', 'cols']
  ];

  storeFieldBindings.forEach(([elKey, stateKey]) => {
    const syncField = (e) => {
      state.store[stateKey] = e.target.value;
      saveState();
      renderCatalogPreview();
    };
    els[elKey].addEventListener('input', syncField);
    els[elKey].addEventListener('change', syncField);
  });

  els.storeLogo.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      state.store.logo = await compressImage(file);
      els.btnRemoveLogo.hidden = false;
      saveState();
      renderCatalogPreview();
      showToast('Logotipo atualizado.');
    } catch {
      showToast('Não foi possível carregar o logotipo.');
    }
  });

  els.btnRemoveLogo.addEventListener('click', () => {
    state.store.logo = '';
    els.storeLogo.value = '';
    els.btnRemoveLogo.hidden = true;
    saveState();
    renderCatalogPreview();
  });

  // Eventos do formulário de item
  els.itemForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = els.itemName.value.trim();
    if (!name) {
      els.itemName.focus();
      showToast('Informe o nome do produto ou serviço.');
      return;
    }

    const editingId = els.editingId.value;
    const existing = state.items.find((i) => i.id === editingId);

    let imageData = existing ? existing.image : '';
    const file = els.itemImage.files?.[0];
    if (file) {
      try {
        imageData = await compressImage(file);
      } catch {
        showToast('Erro ao processar a foto do item.');
        return;
      }
    }

    const payload = {
      id: editingId || `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      price: els.itemPrice.value.trim(),
      category: els.itemCategory.value.trim(),
      description: els.itemDescription.value.trim(),
      image: imageData
    };

    if (editingId && existing) {
      const idx = state.items.findIndex((i) => i.id === editingId);
      state.items[idx] = payload;
      showToast('Item atualizado no catálogo.');
    } else {
      state.items.push(payload);
      showToast('Item adicionado ao catálogo.');
    }

    saveState();
    renderAll();
    resetItemForm();
  });

  els.btnCancelEdit.addEventListener('click', resetItemForm);

  // Editar / Excluir item
  els.editorItemsList.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;

    const { action, id } = btn.dataset;
    const item = state.items.find((i) => i.id === id);
    if (!item) return;

    if (action === 'delete') {
      state.items = state.items.filter((i) => i.id !== id);
      if (els.editingId.value === id) resetItemForm();
      saveState();
      renderAll();
      showToast('Item removido.');
      return;
    }

    if (action === 'edit') {
      els.editingId.value = item.id;
      els.itemName.value = item.name;
      els.itemPrice.value = item.price;
      els.itemCategory.value = item.category;
      els.itemDescription.value = item.description;
      els.itemImage.value = '';
      els.btnSaveItem.textContent = 'Salvar alterações';
      els.btnCancelEdit.hidden = false;
      els.itemName.focus();
      els.itemForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });

  // Limpar tudo
  els.btnClearAll.addEventListener('click', () => {
    if (state.items.length === 0 && !state.store.name) return;
    if (!window.confirm('Deseja apagar todos os dados e itens do catálogo?')) return;
    state = cloneDefaultState();
    localStorage.removeItem(STORAGE_KEY);
    syncStoreInputs();
    resetItemForm();
    renderAll();
    showToast('Catálogo limpo.');
  });

  // Hooks de impressão / PDF
  function handleBeforePrint() {
    isPrinting = true;
    els.catalogDoc.classList.add('is-printing');
  }

  function handleAfterPrint() {
    isPrinting = false;
    els.catalogDoc.classList.remove('is-printing');
  }

  window.addEventListener('beforeprint', handleBeforePrint);
  window.addEventListener('afterprint', handleAfterPrint);

  // Exportar PDF (vetorial via impressão do navegador)
  els.btnExportPdf.addEventListener('click', () => {
    if (state.items.length === 0) {
      showToast('Adicione pelo menos um item antes de gerar o PDF.');
      return;
    }

    const previousTitle = document.title;
    const cleanName = (state.store.name || 'Catalogo')
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '_');

    document.title = `${cleanName}_CatalogaAki`;
    handleBeforePrint();
    window.print();
    setTimeout(() => {
      document.title = previousTitle;
      handleAfterPrint();
    }, 600);
  });

  // PWA: Detecção de instalação e botão Instalar App
  function isAppInstalled() {
    const isStandaloneDisplay =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches;
    const isIosStandalone = Boolean(window.navigator.standalone);
    const isAndroidApp = document.referrer.startsWith('android-app://');
    return isStandaloneDisplay || isIosStandalone || isAndroidApp;
  }

  function syncInstallButton() {
    if (isAppInstalled()) {
      deferredInstallPrompt = null;
      els.btnInstall.hidden = true;
      return;
    }
    els.btnInstall.hidden = !deferredInstallPrompt;
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    if (isAppInstalled()) {
      deferredInstallPrompt = null;
      els.btnInstall.hidden = true;
      return;
    }
    deferredInstallPrompt = e;
    syncInstallButton();
  });

  els.btnInstall.addEventListener('click', async () => {
    if (!deferredInstallPrompt || isAppInstalled()) {
      syncInstallButton();
      return;
    }
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      deferredInstallPrompt = null;
      els.btnInstall.hidden = true;
      showToast('CatalogaAki! instalado no dispositivo.');
    } else {
      syncInstallButton();
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    els.btnInstall.hidden = true;
  });

  const displayModeQuery = window.matchMedia('(display-mode: standalone)');
  if (typeof displayModeQuery.addEventListener === 'function') {
    displayModeQuery.addEventListener('change', syncInstallButton);
  }

  // Registro do Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Inicialização
  syncStoreInputs();
  renderAll();
  syncInstallButton();
})();
