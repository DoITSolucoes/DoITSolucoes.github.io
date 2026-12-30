/* ==========================================================================
   BoraFecha — Lógica Single Page (100% Client-Side + localStorage + QR Offline)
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
        itens:
          Array.isArray(orc.itens) && orc.itens.length
            ? orc.itens
            : [{ desc: "", qtd: 1, valor: 0 }]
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
   Navegação Single Page (Tabs + Hash, abertura padrão em #home)
   -------------------------------------------------------------------------- */
function setActiveTab(tabName, updateHash = true) {
  const validTabs = ["home", "orcamento", "preco", "caixa", "pix"];
  const target = validTabs.includes(tabName) ? tabName : "home";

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

  if (target === "home") {
    syncHome();
  }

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
  setActiveTab(initialHash || "home", !initialHash);
}

/* --------------------------------------------------------------------------
   Tela Home (neutra / hub)
   -------------------------------------------------------------------------- */
function syncHome() {
  const nomeEl = $("#home-nome-empresa");
  const saldoEl = $("#home-saldo");

  if (nomeEl) {
    nomeEl.textContent = state.settings.nome || "MEI";
  }

  if (saldoEl) {
    let entradas = 0;
    let saidas = 0;
    state.caixa.forEach((tx) => {
      const val = Number(tx.valor) || 0;
      if (tx.tipo === "entrada") entradas += val;
      else saidas += val;
    });
    saldoEl.textContent = fmtBRL(entradas - saidas);
  }
}

function initHome() {
  $("#btn-go-home")?.addEventListener("click", () => setActiveTab("home"));
  $("#home-btn-settings")?.addEventListener("click", () => $("#btn-open-settings")?.click());

  $$(".home-tile[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.goto));
  });

  syncHome();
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
    syncHome();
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
  return state.orcamento.itens.reduce(
    (acc, it) => acc + (Number(it.qtd) || 0) * (Number(it.valor) || 0),
    0
  );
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
  $("#orc-tipo").addEventListener("change", (e) => {
    state.orcamento.tipo = e.target.value;
    saveOrcamento();
  });
  $("#orc-cliente").addEventListener("input", (e) => {
    state.orcamento.cliente = e.target.value;
    saveOrcamento();
  });
  $("#orc-telefone").addEventListener("input", (e) => {
    state.orcamento.telefone = e.target.value;
    saveOrcamento();
  });
  $("#orc-prazo").addEventListener("input", (e) => {
    state.orcamento.prazo = e.target.value;
    saveOrcamento();
  });
  $("#orc-obs").addEventListener("input", (e) => {
    state.orcamento.obs = e.target.value;
    saveOrcamento();
  });

  $("#btn-add-item").addEventListener("click", () => {
    state.orcamento.itens.push({ desc: "", qtd: 1, valor: 0 });
    saveOrcamento();
    renderOrcamento();
  });

  $("#btn-orc-whatsapp").addEventListener("click", () => {
    const text = encodeURIComponent(buildOrcamentoTexto());
    const phone = onlyDigits(state.orcamento.telefone);
    const url = phone
      ? `https://wa.me/55${phone}?text=${text}`
      : `https://wa.me/?text=${text}`;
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
  [
    "#preco-material",
    "#preco-horas",
    "#preco-valor-hora",
    "#preco-despesas",
    "#preco-taxa",
    "#preco-margem"
  ].forEach((id) => $(id).addEventListener("input", calcPreco));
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
    syncHome();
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

  syncHome();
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
    showToast(
      state.caixaTipoSubmit === "entrada" ? "Entrada registrada!" : "Saída registrada!"
    );
  });

  $("#btn-export-csv").addEventListener("click", () => {
    const rows = [["Data", "Tipo", "Descricao", "Valor"]];
    state.caixa.forEach((tx) =>
      rows.push([
        tx.data,
        tx.tipo,
        `"${String(tx.desc).replace(/"/g, '""')}"`,
        String(tx.valor).replace(".", ",")
      ])
    );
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
   Aba 4: Gerador Pix Copia e Cola (EMV + CRC16)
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
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function buildPixPayload(chave, nome, cidade, valor, txid) {
  const cleanKey = String(chave || "").trim();
  const cleanName =
    (nome || "BORAFECHA")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .slice(0, 25)
      .toUpperCase() || "BORAFECHA";
  const cleanCity =
    (cidade || "SAO PAULO")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .slice(0, 15)
      .toUpperCase() || "SAO PAULO";
  const cleanTxid = (txid || "***").replace(/[^A-Za-z0-9*]/g, "").slice(0, 25) || "***";

  const merchantAccount = emvField("00", "br.gov.bcb.pix") + emvField("01", cleanKey);
  const additionalData = emvField("05", cleanTxid);

  const payload =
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

/* --------------------------------------------------------------------------
   Gerador Real de QR Code Offline (ISO-18004, ECC M, sem CDN)
   -------------------------------------------------------------------------- */
const QRCodeLocal = (() => {
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  const gfMul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

  function rsGeneratorPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const msg = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const coef = msg[i];
      if (!coef) continue;
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] ^= gfMul(gen[j], coef);
      }
    }
    return msg.slice(data.length);
  }

  const VERSION_SPECS = [
    null,
    { total: 26, ec: 10, cap: 14 },
    { total: 44, ec: 16, cap: 26 },
    { total: 70, ec: 26, cap: 42 },
    { total: 100, ec: 18, blocks: 2, cap: 62 },
    { total: 134, ec: 24, blocks: 2, cap: 84 },
    { total: 172, ec: 16, blocks: 4, cap: 106 },
    { total: 196, ec: 18, blocks: 4, cap: 122 },
    { total: 242, ec: 22, blocks: 4, cap: 152 },
    { total: 292, ec: 22, blocks: 5, cap: 180 },
    { total: 346, ec: 26, blocks: 6, cap: 213 }
  ];

  function pickVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      if (byteLen <= VERSION_SPECS[v].cap) return v;
    }
    return null;
  }

  function getBlockLayout(version, totalCodewords, ecPerBlock) {
    const spec = VERSION_SPECS[version];
    const blocks = spec.blocks || 1;
    const ec = ecPerBlock || spec.ec;
    const dataTotal = totalCodewords - ec * blocks;
    const baseLen = Math.floor(dataTotal / blocks);
    const extra = dataTotal % blocks;
    const layouts = [];
    for (let b = 0; b < blocks; b++) {
      layouts.push({
        dataLen: baseLen + (b >= blocks - extra ? 1 : 0),
        ecLen: ec
      });
    }
    return layouts;
  }

  function buildDataCodewords(bytes, version) {
    const spec = VERSION_SPECS[version];
    const totalBlocks = spec.blocks || 1;
    const totalDataCodewords = spec.total - spec.ec * totalBlocks;
    const ccBits = version <= 9 ? 8 : 16;

    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    pushBits(0b0100, 4);
    pushBits(bytes.length, ccBits);
    for (const b of bytes) pushBits(b, 8);

    const maxBits = totalDataCodewords * 8;
    const term = Math.min(4, maxBits - bits.length);
    if (term > 0) pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let cw = 0;
      for (let j = 0; j < 8; j++) cw = (cw << 1) | bits[i + j];
      codewords.push(cw);
    }

    const pads = [0xec, 0x11];
    let p = 0;
    while (codewords.length < totalDataCodewords) {
      codewords.push(pads[p % 2]);
      p++;
    }
    return codewords;
  }

  function interleave(codewords, version) {
    const spec = VERSION_SPECS[version];
    const layouts = getBlockLayout(version, spec.total, spec.ec);
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;

    for (const l of layouts) {
      const slice = codewords.slice(offset, offset + l.dataLen);
      offset += l.dataLen;
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, l.ecLen));
    }

    const out = [];
    const maxData = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxData; i++) {
      for (const b of dataBlocks) if (i < b.length) out.push(b[i]);
    }
    const maxEc = Math.max(...ecBlocks.map((b) => b.length));
    for (let i = 0; i < maxEc; i++) {
      for (const b of ecBlocks) if (i < b.length) out.push(b[i]);
    }
    return out;
  }

  const ALIGN_CENTERS = {
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50]
  };

  function createMatrix(version) {
    const size = version * 4 + 17;
    const grid = Array.from({ length: size }, () => new Int8Array(size));
    const reserved = Array.from({ length: size }, () => new Uint8Array(size));

    const setModule = (r, c, dark, isReserved = true) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      grid[r][c] = dark ? 1 : -1;
      if (isReserved) reserved[r][c] = 1;
    };

    const drawFinder = (top, left) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = top + r;
          const cc = left + c;
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
          const inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setModule(rr, cc, inBox && (border || center));
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    const centers = ALIGN_CENTERS[version];
    if (centers) {
      for (const r of centers) {
        for (const c of centers) {
          if (reserved[r][c]) continue;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
              setModule(r + dr, c + dc, dark);
            }
          }
        }
      }
    }

    for (let i = 8; i < size - 8; i++) {
      if (!reserved[6][i]) setModule(6, i, i % 2 === 0);
      if (!reserved[i][6]) setModule(i, 6, i % 2 === 0);
    }

    setModule(size - 8, 8, true);

    for (let i = 0; i < 9; i++) {
      reserved[8][i] = 1;
      reserved[i][8] = 1;
    }
    for (let i = 0; i < 8; i++) {
      reserved[8][size - 1 - i] = 1;
      reserved[size - 1 - i][8] = 1;
    }

    if (version >= 7) {
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 3; j++) {
          reserved[i][size - 11 + j] = 1;
          reserved[size - 11 + j][i] = 1;
        }
      }
    }

    return { size, grid, reserved };
  }

  function placeBits(matrix, bits) {
    const { size, grid, reserved } = matrix;
    let idx = 0;
    let dir = -1;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col = 5;
      for (let count = 0; count < size; count++) {
        const row = dir === -1 ? size - 1 - count : count;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (reserved[row][c]) continue;
          const bit = idx < bits.length ? bits[idx++] : 0;
          grid[row][c] = bit ? 1 : -1;
        }
      }
      dir = -dir;
    }
  }

  function maskFn(id, r, c) {
    switch (id) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function formatBits(ecBits, maskId) {
    const data = (ecBits << 3) | maskId;
    let rem = data << 10;
    const gen = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= gen << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function versionBits(version) {
    let rem = version << 12;
    const gen = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((rem >>> i) & 1) rem ^= gen << (i - 12);
    }
    return (version << 12) | rem;
  }

  function applyFormatAndVersion(matrix, version, maskId) {
    const { size, grid } = matrix;
    const fmt = formatBits(0b00, maskId);
    const coordsA = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >>> (14 - i)) & 1 ? 1 : -1;
      const [r, c] = coordsA[i];
      grid[r][c] = bit;
    }
    for (let i = 0; i < 7; i++) {
      const bit = (fmt >>> (14 - i)) & 1 ? 1 : -1;
      grid[size - 1 - i][8] = bit;
    }
    for (let i = 7; i < 15; i++) {
      const bit = (fmt >>> (14 - i)) & 1 ? 1 : -1;
      grid[8][size - 15 + i] = bit;
    }

    if (version >= 7) {
      const ver = versionBits(version);
      for (let i = 0; i < 18; i++) {
        const bit = (ver >>> i) & 1 ? 1 : -1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        grid[r][c] = bit;
        grid[c][r] = bit;
      }
    }
  }

  function penaltyScore(grid, size) {
    let score = 0;
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (grid[r][c] === grid[r][c - 1]) run++;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (grid[r][c] === grid[r - 1][c]) run++;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }
    return score;
  }

  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text || "")));
    const version = pickVersion(bytes.length);
    if (!version) return null;

    const dataCw = buildDataCodewords(bytes, version);
    const stream = interleave(dataCw, version);
    const bits = [];
    for (const cw of stream) {
      for (let i = 7; i >= 0; i--) bits.push((cw >>> i) & 1);
    }

    const base = createMatrix(version);
    placeBits(base, bits);

    let bestMask = 0;
    let bestScore = Infinity;
    let bestGrid = null;

    for (let m = 0; m < 8; m++) {
      const candidate = base.grid.map((row) => row.slice());
      for (let r = 0; r < base.size; r++) {
        for (let c = 0; c < base.size; c++) {
          if (base.reserved[r][c]) continue;
          const dark = candidate[r][c] === 1;
          candidate[r][c] = (dark ^ maskFn(m, r, c)) ? 1 : -1;
        }
      }
      const tempMatrix = { size: base.size, grid: candidate, reserved: base.reserved };
      applyFormatAndVersion(tempMatrix, version, m);
      const sc = penaltyScore(candidate, base.size);
      if (sc < bestScore) {
        bestScore = sc;
        bestMask = m;
        bestGrid = candidate;
      }
    }

    return { size: base.size, grid: bestGrid, mask: bestMask };
  }

  function drawToCanvas(canvas, text) {
    const ctx = canvas.getContext("2d");
    const sizePx = canvas.width;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sizePx, sizePx);

    const qr = encode(text);
    if (!qr) {
      ctx.fillStyle = "#0d0d0f";
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Texto Pix longo para QR v10", sizePx / 2, sizePx / 2 - 8);
      ctx.fillText("Use o Copia e Cola abaixo", sizePx / 2, sizePx / 2 + 12);
      return false;
    }

    const quiet = 4;
    const totalModules = qr.size + quiet * 2;
    const cell = sizePx / totalModules;

    ctx.fillStyle = "#0d0d0f";
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.grid[r][c] === 1) {
          const x0 = Math.floor((c + quiet) * cell);
          const y0 = Math.floor((r + quiet) * cell);
          const x1 = Math.ceil((c + quiet + 1) * cell);
          const y1 = Math.ceil((r + quiet + 1) * cell);
          ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        }
      }
    }
    return true;
  }

  return { encode, drawToCanvas };
})();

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
    const payload = buildPixPayload(
      chave,
      state.settings.nome,
      state.settings.cidade,
      valor,
      txid
    );

    $("#pix-copia-cola").value = payload;
    $("#pix-resultado").hidden = false;
    const ok = QRCodeLocal.drawToCanvas($("#pix-qr-canvas"), payload);
    showToast(ok ? "QR Code Pix gerado!" : "Copia e Cola pronto!");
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
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json"
    });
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
        if (data.settings) {
          state.settings = { ...state.settings, ...data.settings };
          saveSettings();
        }
        if (Array.isArray(data.caixa)) {
          state.caixa = data.caixa;
          saveCaixa();
        }
        if (data.orcamento) {
          state.orcamento = { ...state.orcamento, ...data.orcamento };
          saveOrcamento();
        }
        syncHome();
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
initHome();
initSettingsModal();
initOrcamento();
initPreco();
initCaixa();
initPix();
initBackup();
initSW();
