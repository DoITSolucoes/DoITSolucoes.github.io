/* ==========================================================================
   BoraFecha — Lógica Single Page (100% Client-Side + localStorage)
   ========================================================================== */

const STORAGE_KEYS = {
  settings: "borafecha_settings_v1",
  caixa: "borafecha_caixa_v1",
  orcamento: "borafecha_orcamento_v1"
};

const MEI_LIMIT_ANNUAL = 81000;

const state = {
  settings: {
    nome: "",
    doc: "",
    tel: "",
    cidade: "SAO PAULO",
    pix: ""
  },
  caixa: [],
  orcamento: {
    tipo: "ORÇAMENTO",
    cliente: "",
    telefone: "",
    prazo: "Válido por 7 dias",
    obs: "",
    itens: [{ desc: "", qtd: 1, valor: 0 }]
  },
  caixaTipoSubmit: "entrada"
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const fmtBRL = (val) =>
  Number(val || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });

const onlyDigits = (str) => String(str || "").replace(/\D+/g, "");

const escapeHTML = (str) =>
  String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

let toastTimer = null;
function showToast(msg) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2600);
}

/* --------------------------------------------------------------------------
   Persistência localStorage
   -------------------------------------------------------------------------- */
function loadState() {
  try {
    const cfg = JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || "null");
    if (cfg && typeof cfg === "object") state.settings = { ...state.settings, ...cfg };
  } catch (_) {}

  try {
    const cx = JSON.parse(localStorage.getItem(STORAGE_KEYS.caixa) || "[]");
    if (Array.isArray(cx)) state.caixa = cx;
  } catch (_) {}

  try {
    const orc = JSON.parse(localStorage.getItem(STORAGE_KEYS.orcamento) || "null");
    if (orc && typeof orc === "object") {
      state.orcamento = {
        ...state.orcamento,
        ...orc,
        itens: Array.isArray(orc.itens) && orc.itens.length ? orc.itens : [{ desc: "", qtd: 1, valor: 0 }]
      };
    }
  } catch (_) {}
}

function saveSettings() {
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state.settings));
}

function saveCaixa() {
  localStorage.setItem(STORAGE_KEYS.caixa, JSON.stringify(state.caixa));
}

function saveOrcamento() {
  localStorage.setItem(STORAGE_KEYS.orcamento, JSON.stringify(state.orcamento));
}

/* --------------------------------------------------------------------------
   Navegação Single Page (Tabs + Hash)
   -------------------------------------------------------------------------- */
function setActiveTab(tabName, updateHash = true) {
  const validTabs = ["orcamento", "preco", "caixa", "pix"];
  const target = validTabs.includes(tabName) ? tabName : "orcamento";

  $$(".nav-btn").forEach((btn) => {
    const active = btn.dataset.tab === target;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });

  $$(".tab-panel").forEach((panel) => {
    const active = panel.id === `tab-${target}`;
    panel.classList.toggle("active", active);
    panel.hidden = !active;
  });

  if (target === "pix") {
    $("#pix-aviso").hidden = Boolean(state.settings.pix.trim());
  }

  if (updateHash) {
    history.replaceState(null, "", `#${target}`);
  }
}

function initNav() {
  $$(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  window.addEventListener("hashchange", () => {
    setActiveTab(location.hash.replace("#", ""), false);
  });

  const initialHash = location.hash.replace("#", "");
  setActiveTab(initialHash || "orcamento", false);
}

/* --------------------------------------------------------------------------
   Modal de Configurações (Meus Dados / Pix)
   -------------------------------------------------------------------------- */
function initSettingsModal() {
  const modal = $("#modal-settings");
  const form = $("#form-settings");

  $("#btn-open-settings").addEventListener("click", () => {
    $("#cfg-nome").value = state.settings.nome;
    $("#cfg-doc").value = state.settings.doc;
    $("#cfg-tel").value = state.settings.tel;
    $("#cfg-cidade").value = state.settings.cidade || "SAO PAULO";
    $("#cfg-pix").value = state.settings.pix;
    if (typeof modal.showModal === "function") {
      modal.showModal();
    } else {
      modal.setAttribute("open", "");
    }
  });

  $("#btn-close-settings").addEventListener("click", () => {
    modal.close?.();
    modal.removeAttribute("open");
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    state.settings = {
      nome: $("#cfg-nome").value.trim(),
      doc: $("#cfg-doc").value.trim(),
      tel: $("#cfg-tel").value.trim(),
      cidade: ($("#cfg-cidade").value.trim() || "SAO PAULO").toUpperCase(),
      pix: $("#cfg-pix").value.trim()
    };
    saveSettings();
    $("#pix-aviso").hidden = Boolean(state.settings.pix);
    modal.close?.();
    modal.removeAttribute("open");
    showToast("Dados salvos!");
  });
}

/* --------------------------------------------------------------------------
   Aba 1: Orçamento e Recibo
   -------------------------------------------------------------------------- */
function calcOrcamentoTotal() {
  return state.orcamento.itens.reduce((acc, it) => acc + (Number(it.qtd) || 0) * (Number(it.valor) || 0), 0);
}

function renderOrcamento() {
  const { tipo, cliente, telefone, prazo, obs, itens } = state.orcamento;
  $("#orc-tipo").value = tipo;
  $("#orc-cliente").value = cliente;
  $("#orc-telefone").value = telefone;
  $("#orc-prazo").value = prazo;
  $("#orc-obs").value = obs;

  const container = $("#orc-itens-lista");
  container.innerHTML = "";

  itens.forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "item-row";
    row.innerHTML = `
      <input type="text" class="item-desc" placeholder="Serviço ou produto" value="${escapeHTML(item.desc)}" aria-label="Descrição do item ${idx + 1}">
      <input type="number" class="item-qtd" min="1" step="1" value="${item.qtd || 1}" aria-label="Quantidade do item ${idx + 1}" inputmode="numeric">
      <input type="number" class="item-valor" min="0" step="0.01" value="${item.valor || ""}" placeholder="0,00" aria-label="Valor unitário do item ${idx + 1}" inputmode="decimal">
      <button type="button" class="btn btn-ghost btn-sm item-remove" aria-label="Remover item ${idx + 1}">✕</button>
    `;

    row.querySelector(".item-desc").addEventListener("input", (e) => {
      state.orcamento.itens[idx].desc = e.target.value;
      saveOrcamento();
    });
    row.querySelector(".item-qtd").addEventListener("input", (e) => {
      state.orcamento.itens[idx].qtd = Math.max(1, Number(e.target.value) || 1);
      saveOrcamento();
      updateOrcamentoTotal();
    });
    row.querySelector(".item-valor").addEventListener("input", (e) => {
      state.orcamento.itens[idx].valor = Math.max(0, Number(e.target.value) || 0);
      saveOrcamento();
      updateOrcamentoTotal();
    });
    row.querySelector(".item-remove").addEventListener("click", () => {
      if (state.orcamento.itens.length === 1) {
        state.orcamento.itens = [{ desc: "", qtd: 1, valor: 0 }];
      } else {
        state.orcamento.itens.splice(idx, 1);
      }
      saveOrcamento();
      renderOrcamento();
    });

    container.appendChild(row);
  });

  updateOrcamentoTotal();
}

function updateOrcamentoTotal() {
  $("#orc-total-display").textContent = fmtBRL(calcOrcamentoTotal());
}

function buildOrcamentoTexto() {
  const { tipo, cliente, prazo, obs, itens } = state.orcamento;
  const empresa = state.settings.nome || "Prestador de Serviço";
  const lines = [
    `*${tipo} — ${empresa}*`,
    cliente ? `Cliente: ${cliente}` : "",
    `Data: ${new Date().toLocaleDateString("pt-BR")}`,
    prazo ? `Validade/Prazo: ${prazo}` : "",
    "",
    "*Itens:*"
  ].filter(Boolean);

  itens.forEach((it) => {
    const subtotal = (Number(it.qtd) || 0) * (Number(it.valor) || 0);
    if (it.desc || subtotal > 0) {
      lines.push(`• ${it.desc || "Item"} (${it.qtd || 1}x) — ${fmtBRL(subtotal)}`);
    }
  });

  lines.push("", `*Total: ${fmtBRL(calcOrcamentoTotal())}*`);
  if (state.settings.pix) lines.push(`Pix: ${state.settings.pix}`);
  if (obs) lines.push("", `Obs: ${obs}`);

  return lines.join("\n");
}

function buildPrintArea() {
  const { tipo, cliente, prazo, obs, itens } = state.orcamento;
  const empresa = state.settings.nome || "BoraFecha";
  const doc = state.settings.doc ? `<br>CNPJ/CPF: ${escapeHTML(state.settings.doc)}` : "";
  const tel = state.settings.tel ? `<br>WhatsApp: ${escapeHTML(state.settings.tel)}` : "";

  const rows = itens
    .map((it) => {
      const qtd = Number(it.qtd) || 1;
      const val = Number(it.valor) || 0;
      return `<tr>
        <td>${escapeHTML(it.desc || "Item")}</td>
        <td>${qtd}</td>
        <td>${fmtBRL(val)}</td>
        <td>${fmtBRL(qtd * val)}</td>
      </tr>`;
    })
    .join("");

  $("#print-area").innerHTML = `
    <div class="print-header">
      <div>
        <strong>${escapeHTML(empresa)}</strong>${doc}${tel}
      </div>
      <div style="text-align:right">
        <strong>${escapeHTML(tipo)}</strong><br>
        ${new Date().toLocaleDateString("pt-BR")}
      </div>
    </div>
    <p><strong>Cliente:</strong> ${escapeHTML(cliente || "Não informado")}<br>
    <strong>Prazo/Validade:</strong> ${escapeHTML(prazo || "-")}</p>
    <table class="print-table">
      <thead>
        <tr><th>Descrição</th><th>Qtd</th><th>Unit.</th><th>Subtotal</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="print-total">Total: ${fmtBRL(calcOrcamentoTotal())}</div>
    ${state.settings.pix ? `<p><strong>Chave Pix:</strong> ${escapeHTML(state.settings.pix)}</p>` : ""}
    ${obs ? `<p><strong>Observações:</strong> ${escapeHTML(obs)}</p>` : ""}
  `;
}

function initOrcamento() {
  $("#orc-tipo").addEventListener("change", (e) => { state.orcamento.tipo = e.target.value; saveOrcamento(); });
  $("#orc-cliente").addEventListener("input", (e) => { state.orcamento.cliente = e.target.value; saveOrcamento(); });
  $("#orc-telefone").addEventListener("input", (e) => { state.orcamento.telefone = e.target.value; saveOrcamento(); });
  $("#orc-prazo").addEventListener("input", (e) => { state.orcamento.prazo = e.target.value; saveOrcamento(); });
  $("#orc-obs").addEventListener("input", (e) => { state.orcamento.obs = e.target.value; saveOrcamento(); });

  $("#btn-add-item").addEventListener("click", () => {
    state.orcamento.itens.push({ desc: "", qtd: 1, valor: 0 });
    saveOrcamento();
    renderOrcamento();
  });

  $("#btn-orc-whatsapp").addEventListener("click", () => {
    const text = encodeURIComponent(buildOrcamentoTexto());
    const phone = onlyDigits(state.orcamento.telefone);
    const url = phone ? `https://wa.me/55${phone}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, "_blank", "noopener,noreferrer");
  });

  $("#btn-orc-pdf").addEventListener("click", () => {
    buildPrintArea();
    window.print();
  });

  $("#btn-orc-limpar").addEventListener("click", () => {
    state.orcamento = {
      tipo: "ORÇAMENTO",
      cliente: "",
      telefone: "",
      prazo: "Válido por 7 dias",
      obs: "",
      itens: [{ desc: "", qtd: 1, valor: 0 }]
    };
    saveOrcamento();
    renderOrcamento();
    showToast("Orçamento limpo");
  });

  renderOrcamento();
}

/* --------------------------------------------------------------------------
   Aba 2: Calculadora de Preço (Markup Real)
   -------------------------------------------------------------------------- */
function calcPreco() {
  const material = Math.max(0, Number($("#preco-material").value) || 0);
  const horas = Math.max(0, Number($("#preco-horas").value) || 0);
  const valorHora = Math.max(0, Number($("#preco-valor-hora").value) || 0);
  const despesas = Math.max(0, Number($("#preco-despesas").value) || 0);
  const taxaPct = Math.min(99, Math.max(0, Number($("#preco-taxa").value) || 0)) / 100;
  const margemPct = Math.min(95, Math.max(0, Number($("#preco-margem").value) || 0)) / 100;

  const custoTotal = material + horas * valorHora + despesas;
  const precoMinimo = custoTotal / (1 - taxaPct);
  const divisorIdeal = Math.max(0.05, 1 - taxaPct - margemPct);
  const precoIdeal = custoTotal / divisorIdeal;
  const lucroLiquido = precoIdeal * (1 - taxaPct) - custoTotal;

  $("#res-custo").textContent = fmtBRL(custoTotal);
  $("#res-minimo").textContent = fmtBRL(precoMinimo);
  $("#res-ideal").textContent = fmtBRL(precoIdeal);
  $("#res-lucro").textContent = `Lucro líquido estimado: ${fmtBRL(lucroLiquido)}`;
}

function initPreco() {
  ["#preco-material", "#preco-horas", "#preco-valor-hora", "#preco-despesas", "#preco-taxa", "#preco-margem"]
    .forEach((id) => $(id).addEventListener("input", calcPreco));
  calcPreco();
}

/* --------------------------------------------------------------------------
   Aba 3: Controle de Caixa + Teto MEI + CSV
   -------------------------------------------------------------------------- */
function renderCaixa() {
  const currentYear = String(new Date().getFullYear());
  let entradas = 0;
  let saidas = 0;
  let faturamentoAno = 0;

  state.caixa.forEach((tx) => {
    const val = Number(tx.valor) || 0;
    if (tx.tipo === "entrada") {
      entradas += val;
      if (String(tx.data || "").startsWith(currentYear)) faturamentoAno += val;
    } else {
      saidas += val;
    }
  });

  const saldo = entradas - saidas;
  $("#cx-entradas").textContent = fmtBRL(entradas);
  $("#cx-saidas").textContent = fmtBRL(saidas);
  $("#cx-saldo").textContent = fmtBRL(saldo);

  const pct = Math.min(100, (faturamentoAno / MEI_LIMIT_ANNUAL) * 100);
  const bar = $("#cx-mei-bar");
  bar.style.width = `${pct.toFixed(1)}%`;
  bar.classList.toggle("warn", pct >= 70 && pct < 90);
  bar.classList.toggle("danger", pct >= 90);
  $("#cx-mei-bar-wrap").setAttribute("aria-valuenow", String(Math.round(pct)));
  $("#cx-mei-percent").textContent = `${pct.toFixed(1)}%`;
  $("#cx-mei-restante").textContent = `Faturado em ${currentYear}: ${fmtBRL(faturamentoAno)} • Restante: ${fmtBRL(Math.max(0, MEI_LIMIT_ANNUAL - faturamentoAno))}`;

  const lista = $("#cx-lista");
  if (!state.caixa.length) {
    lista.innerHTML = `<li class="tx-empty">Nenhum lançamento ainda.</li>`;
    return;
  }

  lista.innerHTML = "";
  state.caixa
    .slice()
    .sort((a, b) => String(b.data).localeCompare(String(a.data)))
    .forEach((tx) => {
      const li = document.createElement("li");
      li.className = "tx-item";
      const isIn = tx.tipo === "entrada";
      li.innerHTML = `
        <div class="tx-meta">
          <span class="tx-desc">${escapeHTML(tx.desc)}</span>
          <span class="tx-date">${escapeHTML(tx.data || "")}</span>
        </div>
        <div class="tx-right">
          <strong class="${isIn ? "text-success" : "text-danger"}">${isIn ? "+" : "−"} ${fmtBRL(tx.valor)}</strong>
          <button type="button" class="btn btn-ghost btn-sm" aria-label="Excluir lançamento">✕</button>
        </div>
      `;
      li.querySelector("button").addEventListener("click", () => {
        state.caixa = state.caixa.filter((item) => item.id !== tx.id);
        saveCaixa();
        renderCaixa();
        showToast("Lançamento removido");
      });
      lista.appendChild(li);
    });
}

function initCaixa() {
  $("#cx-data").value = new Date().toISOString().slice(0, 10);

  $$("#form-caixa button[data-tipo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.caixaTipoSubmit = btn.dataset.tipo;
    });
  });

  $("#form-caixa").addEventListener("submit", (e) => {
    e.preventDefault();
    const desc = $("#cx-desc").value.trim();
    const valor = Number($("#cx-valor").value);
    const data = $("#cx-data").value;
    if (!desc || !(valor > 0)) return;

    state.caixa.push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      tipo: state.caixaTipoSubmit,
      desc,
      valor,
      data
    });
    saveCaixa();
    renderCaixa();
    $("#cx-desc").value = "";
    $("#cx-valor").value = "";
    showToast(state.caixaTipoSubmit === "entrada" ? "Entrada registrada!" : "Saída registrada!");
  });

  $("#btn-export-csv").addEventListener("click", () => {
    const rows = [["Data", "Tipo", "Descricao", "Valor"]];
    state.caixa.forEach((tx) => rows.push([tx.data, tx.tipo, `"${String(tx.desc).replace(/"/g, '""')}"`, String(tx.valor).replace(".", ",")]));
    const csv = rows.map((r) => r.join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `borafecha-caixa-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  renderCaixa();
}

/* --------------------------------------------------------------------------
   Aba 4: Gerador Pix Copia e Cola (EMV + CRC16) & QR Visual
   -------------------------------------------------------------------------- */
function emvField(id, value) {
  const v = String(value);
  return id + String(v.length).padStart(2, "0") + v;
}

function crc16(payload) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function buildPixPayload(chave, nome, cidade, valor, txid) {
  const cleanKey = String(chave || "").trim();
  const cleanName = (nome || "BORAFECHA").normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(0, 25).toUpperCase() || "BORAFECHA";
  const cleanCity = (cidade || "SAO PAULO").normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(0, 15).toUpperCase() || "SAO PAULO";
  const cleanTxid = (txid || "***").replace(/[^A-Za-z0-9*]/g, "").slice(0, 25) || "***";

  const merchantAccount = emvField("00", "br.gov.bcb.pix") + emvField("01", cleanKey);
  const additionalData = emvField("05", cleanTxid);

  let payload =
    emvField("00", "01") +
    emvField("26", merchantAccount) +
    emvField("52", "0000") +
    emvField("53", "986") +
    (valor > 0 ? emvField("54", valor.toFixed(2)) : "") +
    emvField("58", "BR") +
    emvField("59", cleanName) +
    emvField("60", cleanCity) +
    emvField("62", additionalData) +
    "6304";

  return payload + crc16(payload);
}

/* Matriz visual determinística para o canvas quando não há lib externa de QR */
function drawPixMatrix(canvas, text) {
  const ctx = canvas.getContext("2d");
  const size = canvas.width;
  const cells = 29;
  const pad = 16;
  const cellSize = (size - pad * 2) / cells;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#0d0d0f";

  const drawFinder = (gx, gy) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const border = x === 0 || x === 6 || y === 0 || y === 6;
        const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        if (border || center) {
          ctx.fillRect(pad + (gx + x) * cellSize, pad + (gy + y) * cellSize, Math.ceil(cellSize), Math.ceil(cellSize));
        }
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(cells - 7, 0);
  drawFinder(0, cells - 7);

  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const inFinder = (x < 8 && y < 8) || (x >= cells - 8 && y < 8) || (x < 8 && y >= cells - 8);
      if (inFinder) continue;
      const bit = ((hash >>> ((x * 7 + y * 13) % 24)) ^ (x * y + iSeed(text, x, y))) & 1;
      if (bit) {
        ctx.fillRect(pad + x * cellSize, pad + y * cellSize, Math.ceil(cellSize), Math.ceil(cellSize));
      }
    }
  }
}

function iSeed(text, x, y) {
  return text.charCodeAt((x + y * 3) % text.length) || 0;
}

function initPix() {
  $("#btn-gerar-pix").addEventListener("click", () => {
    const chave = state.settings.pix.trim();
    if (!chave) {
      $("#pix-aviso").hidden = false;
      showToast("Cadastre sua chave Pix em Meus Dados");
      return;
    }
    const valor = Number($("#pix-valor").value) || 0;
    const txid = $("#pix-desc").value.trim();
    const payload = buildPixPayload(chave, state.settings.nome, state.settings.cidade, valor, txid);

    $("#pix-copia-cola").value = payload;
    $("#pix-resultado").hidden = false;
    drawPixMatrix($("#pix-qr-canvas"), payload);
    showToast("Código Pix gerado!");
  });

  $("#btn-copiar-pix").addEventListener("click", async () => {
    const code = $("#pix-copia-cola").value;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      showToast("Pix Copia e Cola copiado!");
    } catch (_) {
      $("#pix-copia-cola").select();
      document.execCommand("copy");
      showToast("Pix copiado!");
    }
  });
}

/* --------------------------------------------------------------------------
   Backup e Restauração (.json)
   -------------------------------------------------------------------------- */
function initBackup() {
  $("#btn-backup").addEventListener("click", () => {
    const payload = {
      app: "BoraFecha",
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      caixa: state.caixa,
      orcamento: state.orcamento
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `borafecha-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup exportado!");
  });

  $("#input-restore").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || "{}"));
        if (data.settings) { state.settings = { ...state.settings, ...data.settings }; saveSettings(); }
        if (Array.isArray(data.caixa)) { state.caixa = data.caixa; saveCaixa(); }
        if (data.orcamento) { state.orcamento = { ...state.orcamento, ...data.orcamento }; saveOrcamento(); }
        renderOrcamento();
        renderCaixa();
        showToast("Backup restaurado!");
      } catch (_) {
        showToast("Arquivo de backup inválido");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });
}

/* --------------------------------------------------------------------------
   Registro Service Worker (PWA / Offline)
   -------------------------------------------------------------------------- */
function initSW() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/borafecha/sw.js").catch(() => {});
    });
  }
}

/* Boot */
loadState();
initNav();
initSettingsModal();
initOrcamento();
initPreco();
initCaixa();
initPix();
initBackup();
initSW();
