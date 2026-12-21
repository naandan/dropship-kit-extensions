/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
(function () {
  if (window.__resiWaInjected) return;
  window.__resiWaInjected = true;

  const S = window.RWStock;
  const isShopee = location.hostname.includes("seller.shopee.co.id");
  const isBigSeller = location.hostname.includes("b1.bigseller.pro");

  const STOCK_CONFIG_KEY = "rwStock.config.v1";
  const STORE_CONFIG_KEY = "rwConfig.v1";
  const SEND_CONFIG_KEY = "rwSendConfig.v1";

  const state = {
    lastMessage: "",
    parsed: null,
    previewDirty: false,
    storeConfig: getDefaultStoreConfig(),
    storeConfigTouched: false,
    stockProducts: [],
    stockResults: {},
    stockCheckedAt: 0,
    stockText: "",
    branchConfig: S
      ? S.normalizeBranchConfig(null)
      : { branches: [], phones: {} },
    hiddenBranches: new Set(),
    checking: false,
    sendConfig: getDefaultSendConfig(),
    sendConfigTouched: false,
    pdfUrl: "",
    sending: false
  };

  let storeConfigReady = null;

  function createPanel() {
    const panel = document.createElement("div");
    panel.id = "resi-wa-panel";

    panel.innerHTML = `
      <div class="rw-head">Resi WA</div>
      <div class="rw-actions">
        <button class="rw-btn" id="rw-extract">Ambil Data PDF</button>
        <button class="rw-btn" id="rw-check-stock">Cek Stok</button>
        <button class="rw-btn" id="rw-copy" disabled>Salin Pesan</button>
      </div>
      <div class="rw-status" id="rw-status">Siap. Tunggu label muncul, lalu klik Ambil Data PDF.</div>
      <textarea id="rw-preview" placeholder="Hasil pesan akan muncul di sini..."></textarea>
      <details id="rw-stock-box">
        <summary>Stok JakartaNotebook</summary>
        <div class="rw-stock-tools">
          <button class="rw-btn rw-btn-sm" id="rw-copy-stock" disabled>Salin Hasil</button>
        </div>
        <div class="rw-stock-result" id="rw-stock-result">Belum ada pengecekan.</div>
        <div class="rw-send-area" id="rw-send-area" hidden>
          <label class="rw-field">
            <span>Kirim ke cabang ready</span>
            <select id="rw-send-branch"></select>
          </label>
          <div class="rw-send-hint" id="rw-send-hint"></div>
          <button class="rw-btn" id="rw-send-wa">Kirim Pesan WA</button>
          <div class="rw-send-status" id="rw-send-result"></div>
        </div>
      </details>
      <details id="rw-store-box">
        <summary>Pengaturan Toko</summary>
        <div class="rw-required-note">Semua kolom wajib diisi sebelum Ambil Data PDF.</div>
        <label class="rw-field">
          <span>Nama Toko <b class="rw-req">*</b></span>
          <input type="text" id="rw-store-name" autocomplete="off" spellcheck="false" placeholder="Wajib diisi" required aria-required="true">
          <small class="rw-hint">Dipakai kalau nama toko tidak terbaca dari PDF.</small>
        </label>
        <label class="rw-field">
          <span>No. WhatsApp <b class="rw-req">*</b></span>
          <input type="text" id="rw-phone" autocomplete="off" spellcheck="false" inputmode="tel" placeholder="Wajib diisi" required aria-required="true">
        </label>
        <label class="rw-field">
          <span>Email <b class="rw-req">*</b></span>
          <input type="email" id="rw-email" autocomplete="off" spellcheck="false" placeholder="Wajib diisi" required aria-required="true">
        </label>
        <div class="rw-config-status" id="rw-config-status">Perubahan tersimpan otomatis.</div>
      </details>
      <details id="rw-branch-box">
        <summary>Pengaturan cabang</summary>
        <div class="rw-branch-groups" id="rw-branch-groups"></div>
      </details>
      <details id="rw-send-box">
        <summary>Pengaturan Kirim Pesan</summary>
        <div class="rw-required-note">Semua kolom wajib diisi sebelum Kirim Pesan WA.</div>
        <label class="rw-field">
          <span>Base URL Gateway <b class="rw-req">*</b></span>
          <input type="url" id="rw-send-base" autocomplete="off" spellcheck="false" placeholder="https://chatline.aeria.my.id" required aria-required="true">
        </label>
        <label class="rw-field">
          <span>API Key <b class="rw-req">*</b></span>
          <input type="text" id="rw-send-api-key" autocomplete="off" spellcheck="false" placeholder="Wajib diisi" required aria-required="true">
        </label>
        <label class="rw-field">
          <span>Client ID <b class="rw-req">*</b></span>
          <input type="text" id="rw-send-client-id" autocomplete="off" spellcheck="false" placeholder="Wajib diisi" required aria-required="true">
        </label>
        <div class="rw-config-status" id="rw-send-status">Perubahan tersimpan otomatis.</div>
      </details>
    `;

    const style = document.createElement("style");
    const fontUrl = (file) => chrome.runtime.getURL("fonts/" + file);
    style.textContent = `
      @font-face {
        font-family: "Poppins";
        font-style: normal;
        font-weight: 400;
        font-display: swap;
        src: url("${fontUrl("poppins-400.woff2")}") format("woff2");
      }

      @font-face {
        font-family: "Poppins";
        font-style: normal;
        font-weight: 500;
        font-display: swap;
        src: url("${fontUrl("poppins-500.woff2")}") format("woff2");
      }

      @font-face {
        font-family: "Poppins";
        font-style: normal;
        font-weight: 600;
        font-display: swap;
        src: url("${fontUrl("poppins-600.woff2")}") format("woff2");
      }

      @font-face {
        font-family: "Poppins";
        font-style: normal;
        font-weight: 700;
        font-display: swap;
        src: url("${fontUrl("poppins-700.woff2")}") format("woff2");
      }

      #resi-wa-panel {
        position: fixed;
        right: 18px;
        top: 175px;
        z-index: 2147483647;
        width: 360px;
        max-height: calc(100vh - 195px);
        overflow-y: auto;
        background: #fff;
        color: #111;
        border: 1px solid #ddd;
        border-radius: 8px;
        box-shadow: 0 8px 28px rgba(0,0,0,.25);
        font: 13px Poppins, Arial, sans-serif;
        padding: 12px;
      }

      #resi-wa-panel .rw-head {
        font-weight: 700;
        margin-bottom: 8px;
      }

      #resi-wa-panel .rw-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }

      #resi-wa-panel .rw-btn {
        border: 0;
        border-radius: 8px;
        padding: 8px 10px;
        margin: 0;
        background: #2563eb;
        color: #fff;
        cursor: pointer;
        font-family: inherit;
        font-weight: 600;
      }

      #resi-wa-panel .rw-btn:disabled {
        background: #bbb;
        cursor: not-allowed;
      }

      #resi-wa-panel .rw-btn-sm {
        padding: 4px 8px;
        font-size: 12px;
      }

      #resi-wa-panel .rw-status {
        font-size: 12px;
        margin: 8px 0;
        color: #444;
      }

      #resi-wa-panel textarea {
        width: 100%;
        min-height: 145px;
        box-sizing: border-box;
        border: 1px solid #ddd;
        border-radius: 8px;
        padding: 8px;
        font: 12px Poppins, Consolas, monospace;
        color: #111;
        background: #fafafa;
      }

      #resi-wa-panel .rw-field {
        display: block;
        margin-top: 6px;
        font-size: 12px;
      }

      #resi-wa-panel .rw-field > span {
        display: block;
        margin-bottom: 2px;
        color: #4b5563;
      }

      #resi-wa-panel .rw-field input {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid #ddd;
        border-radius: 6px;
        padding: 6px 8px;
        font: 12px Poppins, Arial, sans-serif;
        color: #111;
        background: #fafafa;
      }

      #resi-wa-panel .rw-field input:focus {
        outline: 2px solid #bfdbfe;
        border-color: #2563eb;
      }

      #resi-wa-panel .rw-config-status {
        margin-top: 6px;
        font-size: 11px;
        color: #059669;
      }

      #resi-wa-panel .rw-config-status.error {
        color: #b91c1c;
      }

      #resi-wa-panel .rw-req {
        color: #dc2626;
      }

      #resi-wa-panel .rw-required-note {
        margin-top: 4px;
        color: #b45309;
        font-size: 11px;
      }

      #resi-wa-panel .rw-field input.rw-invalid {
        border-color: #dc2626;
        background: #fef2f2;
      }

      #resi-wa-panel .rw-field input.rw-invalid:focus {
        outline: 2px solid #fecaca;
        border-color: #dc2626;
      }

      #resi-wa-panel .rw-hint {
        display: block;
        margin-top: 2px;
        color: #9ca3af;
        font-size: 10px;
      }

      #resi-wa-panel details {
        margin-top: 8px;
      }

      #resi-wa-panel summary {
        cursor: pointer;
        color: #444;
      }

      #resi-wa-panel .rw-stock-tools {
        display: flex;
        justify-content: flex-end;
        margin: 6px 0;
      }

      #resi-wa-panel .rw-stock-result {
        font-size: 12px;
        border: 1px solid #e5e7eb;
        border-radius: 8px;
        padding: 8px;
        max-height: 260px;
        overflow-y: auto;
        background: #fff;
      }

      #resi-wa-panel .rw-stock-hiddenbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 8px;
        padding: 6px 8px;
        background: #f3f4f6;
        border: 1px solid #e5e7eb;
        border-radius: 6px;
      }

      #resi-wa-panel .rw-stock-hidden-label {
        color: #4b5563;
        font-size: 11px;
      }

      #resi-wa-panel .rw-stock-sku {
        border-top: 1px dashed #e5e7eb;
        padding: 6px 0;
      }

      #resi-wa-panel .rw-stock-sku-head {
        display: flex;
        align-items: baseline;
        gap: 6px;
      }

      #resi-wa-panel .rw-stock-combined-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 6px;
      }

      #resi-wa-panel .rw-stock-combined-label {
        font-weight: 700;
      }

      #resi-wa-panel .rw-stock-sku-list {
        margin-top: 2px;
        color: #6b7280;
        font-size: 11px;
        word-break: break-word;
      }

      #resi-wa-panel .rw-stock-sku-name {
        font-family: "Poppins", Consolas, monospace;
        font-weight: 700;
      }

      #resi-wa-panel .rw-stock-qty {
        color: #2563eb;
        font-weight: 700;
      }

      #resi-wa-panel .rw-stock-branches {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 4px;
      }

      #resi-wa-panel .rw-chip {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        background: #eef2ff;
        border: 1px solid #c7d2fe;
        color: #1e3a8a;
        border-radius: 999px;
        padding: 2px 7px;
        font-size: 11px;
        white-space: nowrap;
      }

      #resi-wa-panel .rw-chip-close {
        border: 0;
        background: transparent;
        color: inherit;
        cursor: pointer;
        font: inherit;
        font-weight: 700;
        line-height: 1;
        padding: 0 0 0 1px;
        opacity: 0.6;
      }

      #resi-wa-panel .rw-chip-close:hover {
        opacity: 1;
        color: #b91c1c;
      }

      #resi-wa-panel .rw-stock-none,
      #resi-wa-panel .rw-stock-error {
        margin-top: 4px;
        color: #b91c1c;
      }

      #resi-wa-panel .rw-stock-pending {
        margin-top: 4px;
        color: #6b7280;
      }

      #resi-wa-panel .rw-stock-time {
        margin-top: 8px;
        color: #6b7280;
        font-size: 11px;
      }

      #resi-wa-panel .rw-send-area {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid #e5e7eb;
      }

      #resi-wa-panel .rw-send-area[hidden] {
        display: none;
      }

      #resi-wa-panel .rw-send-area select {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid #ddd;
        border-radius: 6px;
        padding: 6px 8px;
        font: 12px Poppins, Arial, sans-serif;
        color: #111;
        background: #fafafa;
      }

      #resi-wa-panel .rw-send-area .rw-btn {
        width: 100%;
        margin-top: 6px;
      }

      #resi-wa-panel .rw-send-hint {
        margin-top: 4px;
        color: #6b7280;
        font-size: 11px;
      }

      #resi-wa-panel .rw-send-status {
        margin-top: 6px;
        color: #059669;
        font-size: 11px;
        white-space: pre-wrap;
      }

      #resi-wa-panel .rw-send-status.error {
        color: #b91c1c;
      }

      #resi-wa-panel .rw-branch-group {
        margin-bottom: 8px;
      }

      #resi-wa-panel .rw-branch-group-label {
        font-weight: 700;
        margin: 4px 0;
      }

      #resi-wa-panel .rw-branch-option {
        display: flex;
        align-items: flex-start;
        gap: 6px;
        padding: 2px 0;
        font-size: 12px;
        cursor: pointer;
      }

      #resi-wa-panel .rw-branch-option input {
        margin-top: 2px;
      }

      #resi-wa-panel .rw-branch-item {
        margin-bottom: 6px;
      }

      #resi-wa-panel .rw-branch-phone input {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid #ddd;
        border-radius: 6px;
        padding: 4px 6px;
        margin-top: 2px;
        font: 11px Poppins, Arial, sans-serif;
        color: #111;
        background: #fafafa;
      }
    `;

    document.documentElement.appendChild(style);
    document.documentElement.appendChild(panel);

    return panel;
  }

  function findBlobPdfUrl() {
    const selectors = [
      'iframe[src^="blob:https://seller.shopee.co.id/"]',
      'embed[src^="blob:https://seller.shopee.co.id/"]',
      'object[data^="blob:https://seller.shopee.co.id/"]',
      '[src^="blob:https://seller.shopee.co.id/"]',
      '[data^="blob:https://seller.shopee.co.id/"]'
    ];

    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el) {
        const url = el.src || el.data;
        if (url?.startsWith("blob:https://seller.shopee.co.id/")) {
          return url;
        }
      }
    }

    throw new Error("Blob PDF tidak ditemukan di halaman. Pastikan label sudah dimuat.");
  }

  function getPdfUrl() {
    const url = window.location.href;
    if (!url.includes("b1.bigseller.pro/temp/label/") || !url.endsWith(".pdf")) {
      throw new Error("Bukan halaman label PDF BigSeller.");
    }
    return url;
  }

  async function fetchPdfArrayBuffer(url) {
    const res = await fetch(url, {
      method: "GET",
      credentials: "include"
    });

    if (!res.ok) {
      throw new Error(`Gagal download PDF: ${res.status}`);
    }

    const buffer = await res.arrayBuffer();

    if (!buffer || buffer.byteLength < 1000) {
      throw new Error("PDF kosong atau tidak valid.");
    }

    return buffer;
  }

  async function extractTextFromPdf(arrayBuffer, setStatus) {
    if (!window.pdfjsLib) {
      throw new Error("pdf.min.js belum ada di folder libs.");
    }

    window.pdfjsLib.GlobalWorkerOptions.workerSrc = window.RESI_WA_CONFIG.pdfWorkerPath;

    const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pages = [];

    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      setStatus(`Extract PDF halaman ${pageNo}/${pdf.numPages}...`);

      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();

      const items = content.items
        .map(item => ({
          str: String(item.str || "").trim(),
          x: item.transform[4],
          y: item.transform[5]
        }))
        .filter(item => item.str);

      items.sort((a, b) => {
        const dy = Math.round(b.y) - Math.round(a.y);
        if (Math.abs(dy) > 3) return dy;
        return a.x - b.x;
      });

      const lines = [];
      let currentY = null;
      let current = [];

      for (const item of items) {
        if (currentY === null || Math.abs(item.y - currentY) <= 3) {
          current.push(item);
          if (currentY === null) currentY = item.y;
        } else {
          lines.push(
            current
              .sort((a, b) => a.x - b.x)
              .map(i => i.str)
              .join(" ")
          );

          current = [item];
          currentY = item.y;
        }
      }

      if (current.length) {
        lines.push(
          current
            .sort((a, b) => a.x - b.x)
            .map(i => i.str)
            .join(" ")
        );
      }

      pages.push(lines.join("\n"));
    }

    return pages.join("\n\n--- PAGE ---\n\n");
  }

  async function copyText(text) {
    await navigator.clipboard.writeText(text);
  }

  function sendMessage(message) {
    return new Promise(function (resolve, reject) {
      let settled = false;
      const timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        reject(new Error("Waktu permintaan habis. Coba lagi."));
      }, 45000);

      try {
        chrome.runtime.sendMessage(message, function (response) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);

          const lastError =
            chrome.runtime.lastError && chrome.runtime.lastError.message;
          if (lastError) {
            reject(new Error(lastError));
            return;
          }

          resolve(response);
        });
      } catch (error) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  function makeEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function formatCheckedAt(timestamp) {
    if (!timestamp) return "";
    try {
      return new Date(timestamp).toLocaleString("id-ID", {
        dateStyle: "short",
        timeStyle: "short"
      });
    } catch (_) {
      return new Date(timestamp).toLocaleString();
    }
  }

  /* ------------------------------------------------------------------ */
  /* SKU pesanan dari preview                                           */
  /* ------------------------------------------------------------------ */

  function aggregateProducts(list) {
    const map = new Map();

    for (const item of list || []) {
      const sku = S.normalizeSku(item && item.sku);
      if (!sku) continue;

      const qty = Math.max(1, parseInt(item && item.qty, 10) || 1);
      map.set(sku, (map.get(sku) || 0) + qty);
    }

    return Array.from(map, function (entry) {
      return { sku: entry[0], qty: entry[1] };
    });
  }

  /**
   * Baca bagian "SKU Produk :" dari kotak preview. Format yang didukung:
   *   SKU1  2
   *   SKU2  1
   * Qty kosong dianggap 1. SKU yang sama dijumlahkan.
   */
  function parseProductsFromPreview(text) {
    const lines = String(text || "").split(/\r?\n/);
    const startIndex = lines.findIndex(function (line) {
      return /SKU\s*Produk\s*:/i.test(line);
    });

    if (startIndex === -1) return [];

    const products = [];

    for (let index = startIndex; index < lines.length; index++) {
      let line = lines[index].trim();

      if (index === startIndex) {
        line = line.replace(/^.*?SKU\s*Produk\s*:\s*/i, "").trim();
      }

      if (!line) {
        if (products.length) break;
        continue;
      }

      if (/^Email\s*:/i.test(line)) break;

      const match = line.match(/^([A-Za-z0-9._\/-]+)(?:\s+(\d{1,4}))?$/);
      if (!match) break;

      const sku = S.normalizeSku(match[1]);
      if (!sku || sku === "-" || sku === "\u2014") continue;

      products.push({ sku: sku, qty: match[2] || "1" });
    }

    return products;
  }

  function collectOrderProducts() {
    const fromPreview = parseProductsFromPreview(preview.value);
    if (fromPreview.length) return aggregateProducts(fromPreview);

    const parsed = state.parsed;
    if (parsed && Array.isArray(parsed.products)) {
      return aggregateProducts(parsed.products);
    }

    return [];
  }

  /* ------------------------------------------------------------------ */
  /* Pengaturan toko                                                    */
  /* ------------------------------------------------------------------ */

  function getDefaultStoreConfig() {
    const cfg = window.RESI_WA_CONFIG || {};
    return {
      storeName: cfg.defaultStoreName || "",
      phone: cfg.defaultPhone || "",
      email: cfg.defaultEmail || ""
    };
  }

  function pickStoreValue(source, key, fallback) {
    return source && typeof source[key] === "string" ? source[key] : fallback;
  }

  function normalizeStoreConfig(value) {
    const defaults = getDefaultStoreConfig();
    const source = value && typeof value === "object" ? value : {};

    return {
      storeName: pickStoreValue(source, "storeName", defaults.storeName),
      phone: pickStoreValue(source, "phone", defaults.phone),
      email: pickStoreValue(source, "email", defaults.email)
    };
  }

  function applyStoreConfig(config) {
    const cfg = window.RESI_WA_CONFIG || (window.RESI_WA_CONFIG = {});

    cfg.defaultStoreName = config.storeName;
    cfg.defaultPhone = config.phone;
    cfg.defaultEmail = config.email;

    state.storeConfig = {
      storeName: config.storeName,
      phone: config.phone,
      email: config.email
    };
  }

  function renderStoreFields(config) {
    storeNameInput.value = config.storeName;
    phoneInput.value = config.phone;
    emailInput.value = config.email;
  }

  function readStoreFields() {
    return {
      storeName: storeNameInput.value.trim(),
      phone: phoneInput.value.trim(),
      email: emailInput.value.trim()
    };
  }

  function setFieldInvalid(input, invalid) {
    if (!input) return;
    input.classList.toggle("rw-invalid", !!invalid);
  }

  function validateStoreConfig() {
    const config = readStoreFields();
    const fields = [
      { label: "Nama Toko", input: storeNameInput, value: config.storeName },
      { label: "No. WhatsApp", input: phoneInput, value: config.phone },
      { label: "Email", input: emailInput, value: config.email }
    ];

    const missing = [];
    let firstInvalid = null;

    for (const field of fields) {
      const invalid = !field.value;
      setFieldInvalid(field.input, invalid);
      if (invalid) {
        missing.push(field.label);
        if (!firstInvalid) firstInvalid = field.input;
      }
    }

    if (missing.length) {
      storeBox.open = true;
      setConfigStatus("Lengkapi semua kolom wajib.", true);
      if (firstInvalid) firstInvalid.focus();
    }

    return missing;
  }

  async function loadStoreConfig() {
    let stored = null;

    try {
      const data = await chrome.storage.local.get(STORE_CONFIG_KEY);
      stored = data ? data[STORE_CONFIG_KEY] : null;
    } catch (_) {
      stored = null;
    }

    if (state.storeConfigTouched) return;

    const config = stored
      ? normalizeStoreConfig(stored)
      : getDefaultStoreConfig();

    applyStoreConfig(config);
    renderStoreFields(config);

    const missing = [];
    if (!config.storeName) missing.push("Nama Toko");
    if (!config.phone) missing.push("No. WhatsApp");
    if (!config.email) missing.push("Email");

    if (missing.length) {
      storeBox.open = true;
      setStatus(
        "Lengkapi Pengaturan Toko dulu: " + missing.join(", ") + "."
      );
    }
  }

  function updateParsedStoreConfig(config, previous) {
    if (!state.parsed) return;

    state.parsed.phone = config.phone;
    state.parsed.email = config.email;

    const parsedName = String(state.parsed.storeName || "").trim();

    // Nama toko dari PDF tetap dipakai. Nilai pengaturan hanya menggantikan
    // nama default/kosong.
    if (!parsedName || parsedName === previous.storeName) {
      state.parsed.storeName = config.storeName;
    }

    if (state.previewDirty) return;

    const msg = window.ResiParser.formatWhatsApp(state.parsed);
    state.lastMessage = msg;
    preview.value = msg;
    copyBtn.disabled = !msg.trim();
  }

  let storeSaveTimer = null;
  let configStatusTimer = null;

  function setConfigStatus(text, isError) {
    configStatus.textContent = text;
    configStatus.classList.toggle("error", !!isError);

    clearTimeout(configStatusTimer);

    if (!isError) {
      configStatusTimer = setTimeout(function () {
        configStatus.textContent = "Perubahan tersimpan otomatis.";
      }, 1500);
    }
  }

  function scheduleStoreConfigSave(event) {
    state.storeConfigTouched = true;

    if (event && event.target) setFieldInvalid(event.target, false);

    const previous = {
      storeName: state.storeConfig.storeName,
      phone: state.storeConfig.phone,
      email: state.storeConfig.email
    };
    const config = readStoreFields();

    applyStoreConfig(config);
    updateParsedStoreConfig(config, previous);

    if (config.storeName && config.phone && config.email) {
      if (statusEl.textContent.indexOf("Lengkapi Pengaturan Toko") === 0) {
        setStatus("Siap. Tunggu label muncul, lalu klik Ambil Data PDF.");
      }
    }

    configStatus.textContent = "Menyimpan...";
    configStatus.classList.remove("error");

    clearTimeout(storeSaveTimer);
    storeSaveTimer = setTimeout(async function () {
      try {
        await chrome.storage.local.set({ [STORE_CONFIG_KEY]: config });
        setConfigStatus("Tersimpan");
      } catch (_) {
        setConfigStatus("Gagal menyimpan.", true);
      }
    }, 400);
  }

  /* ------------------------------------------------------------------ */
  /* Pengaturan kirim pesan                                             */
  /* ------------------------------------------------------------------ */

  function getDefaultSendConfig() {
    const cfg = window.RESI_WA_CONFIG || {};
    return {
      baseUrl: cfg.defaultSendBaseUrl || "",
      apiKey: cfg.defaultSendApiKey || "",
      clientId: cfg.defaultSendClientId || ""
    };
  }

  function normalizeSendConfig(value) {
    const defaults = getDefaultSendConfig();
    const source = value && typeof value === "object" ? value : {};

    return {
      baseUrl: pickStoreValue(source, "baseUrl", defaults.baseUrl),
      apiKey: pickStoreValue(source, "apiKey", defaults.apiKey),
      clientId: pickStoreValue(source, "clientId", defaults.clientId)
    };
  }

  function renderSendFields(config) {
    sendBaseInput.value = config.baseUrl;
    sendApiKeyInput.value = config.apiKey;
    sendClientIdInput.value = config.clientId;
  }

  function readSendFields() {
    return {
      baseUrl: sendBaseInput.value.trim(),
      apiKey: sendApiKeyInput.value.trim(),
      clientId: sendClientIdInput.value.trim()
    };
  }

  function validateSendConfig() {
    const config = readSendFields();
    const fields = [
      { label: "Base URL Gateway", input: sendBaseInput, value: config.baseUrl },
      { label: "API Key", input: sendApiKeyInput, value: config.apiKey },
      { label: "Client ID", input: sendClientIdInput, value: config.clientId }
    ];

    const missing = [];
    let firstInvalid = null;

    for (const field of fields) {
      const invalid = !field.value;
      setFieldInvalid(field.input, invalid);
      if (invalid) {
        missing.push(field.label);
        if (!firstInvalid) firstInvalid = field.input;
      }
    }

    if (missing.length) {
      sendBox.open = true;
      setSendStatus("Lengkapi semua kolom wajib.", true);
      if (firstInvalid) firstInvalid.focus();
    }

    return missing;
  }

  async function loadSendConfig() {
    let stored = null;

    try {
      const data = await chrome.storage.local.get(SEND_CONFIG_KEY);
      stored = data ? data[SEND_CONFIG_KEY] : null;
    } catch (_) {
      stored = null;
    }

    if (state.sendConfigTouched) return;

    const config = stored ? normalizeSendConfig(stored) : getDefaultSendConfig();
    state.sendConfig = config;
    renderSendFields(config);
  }

  let sendSaveTimer = null;
  let sendStatusTimer = null;

  function setSendStatus(text, isError) {
    sendStatus.textContent = text;
    sendStatus.classList.toggle("error", !!isError);

    clearTimeout(sendStatusTimer);

    if (!isError) {
      sendStatusTimer = setTimeout(function () {
        sendStatus.textContent = "Perubahan tersimpan otomatis.";
      }, 1500);
    }
  }

  function scheduleSendConfigSave(event) {
    state.sendConfigTouched = true;

    if (event && event.target) setFieldInvalid(event.target, false);

    const config = readSendFields();
    state.sendConfig = config;

    sendStatus.textContent = "Menyimpan...";
    sendStatus.classList.remove("error");

    clearTimeout(sendSaveTimer);
    sendSaveTimer = setTimeout(async function () {
      try {
        await chrome.storage.local.set({ [SEND_CONFIG_KEY]: config });
        setSendStatus("Tersimpan");
      } catch (_) {
        setSendStatus("Gagal menyimpan.", true);
      }
    }, 400);
  }

  /* ------------------------------------------------------------------ */
  /* Pengaturan cabang                                                  */
  /* ------------------------------------------------------------------ */

  async function loadBranchConfig() {
    let stored = null;

    try {
      const data = await chrome.storage.local.get(STOCK_CONFIG_KEY);
      stored = data ? data[STOCK_CONFIG_KEY] : null;
    } catch (_) {
      stored = null;
    }

    state.branchConfig = S.normalizeBranchConfig(stored);
  }

  async function saveBranchConfig() {
    try {
      await chrome.storage.local.set({
        [STOCK_CONFIG_KEY]: {
          branches: state.branchConfig.branches,
          phones: state.branchConfig.phones
        }
      });
    } catch (_) {
      // Gagal simpan bukan alasan untuk menghentikan pengecekan.
    }
  }

  let branchSaveTimer = null;

  function scheduleBranchConfigSave() {
    clearTimeout(branchSaveTimer);
    branchSaveTimer = setTimeout(saveBranchConfig, 400);
  }

  function readBranchPhonesFromDom() {
    if (!state.branchConfig.phones) state.branchConfig.phones = {};

    const inputs = branchGroups.querySelectorAll(".rw-branch-phone-input");
    for (const input of inputs) {
      const name = input.dataset.branch;
      if (!name) continue;

      const value = input.value.trim();
      if (value) state.branchConfig.phones[name] = value;
      else delete state.branchConfig.phones[name];
    }
  }

  function onBranchPhoneInput(event) {
    if (!state.branchConfig.phones) state.branchConfig.phones = {};

    const name = event.target.dataset.branch;
    if (!name) return;

    const value = event.target.value.trim();
    if (value) state.branchConfig.phones[name] = value;
    else delete state.branchConfig.phones[name];

    scheduleBranchConfigSave();
  }

  function renderBranchSettings() {
    branchGroups.innerHTML = "";

    const selected = new Set(
      state.branchConfig.branches.map(function (name) {
        return S.normalizeBranchName(name);
      })
    );

    for (const category of S.BRANCH_CATEGORIES) {
      const branches = S.JAKARTANOTEBOOK_BRANCHES.filter(function (branch) {
        return branch.category === category.key;
      });

      if (!branches.length) continue;

      const group = makeEl("div", "rw-branch-group");
      group.appendChild(makeEl("div", "rw-branch-group-label", category.label));

      for (const branch of branches) {
        const item = makeEl("div", "rw-branch-item");

        const label = makeEl("label", "rw-branch-option");
        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = branch.name;
        input.checked = selected.has(S.normalizeBranchName(branch.name));

        const text = makeEl("span", "", branch.short + " \u00b7 " + branch.name);

        label.append(input, text);
        item.appendChild(label);

        const phoneWrap = makeEl("div", "rw-branch-phone");
        const phone = document.createElement("input");
        phone.type = "tel";
        phone.className = "rw-branch-phone-input";
        phone.dataset.branch = branch.name;
        phone.placeholder = "No. WA cabang";
        phone.value =
          (state.branchConfig.phones && state.branchConfig.phones[branch.name]) ||
          "";
        phone.addEventListener("input", onBranchPhoneInput);
        phoneWrap.appendChild(phone);
        item.appendChild(phoneWrap);

        group.appendChild(item);
      }

      branchGroups.appendChild(group);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Hasil stok                                                         */
  /* ------------------------------------------------------------------ */

  function selectedBranchNames() {
    return state.branchConfig.branches.length
      ? state.branchConfig.branches
      : S.BRANCH_NAMES.slice();
  }

  function evaluateEntry(product, branchNames) {
    const entry = state.stockResults[product.sku];

    if (!entry || entry.pending) return { status: "pending" };
    if (entry.error) return { status: "error", message: entry.error };

    const raw = entry.raw;

    if (!raw || raw.matched === false) return { status: "notfound" };
    if (raw.isActive === false) return { status: "inactive" };

    const branches = Array.isArray(raw.branches) ? raw.branches : [];
    if (!branches.length) return { status: "inactive" };

    const ready = [];

    for (const name of branchNames) {
      const key = S.normalizeBranchName(name);
      const branch = branches.find(function (item) {
        return S.normalizeBranchName(item.name) === key;
      });

      if (branch && S.isBranchAvailable(branch, product.qty)) {
        ready.push({ name: name, branch: branch });
      }
    }

    return { status: "ok", ready: ready };
  }

  function stockStatusMessage(result) {
    if (result.status === "error") return "Gagal: " + result.message;
    if (result.status === "notfound") {
      return "SKU tidak ditemukan di JakartaNotebook.";
    }
    if (result.status === "inactive") {
      return "Produk nonaktif atau tanpa data stok.";
    }
    if (result.status === "pending") return "Memproses...";
    return "Tidak ada cabang ready.";
  }

  /**
   * Satu resi bisa berisi lebih dari satu SKU. Untuk itu cabang yang
   * ditampilkan hanya cabang yang ready untuk SEMUA SKU di resi tersebut.
   */
  function combineEntryResults(entries) {
    const pending = entries.some(function (entry) {
      return entry.result.status === "pending";
    });
    if (pending) return { status: "pending" };

    const failed = entries.filter(function (entry) {
      return entry.result.status !== "ok";
    });
    if (failed.length) return { status: "blocked", failed: failed };

    const common = [];

    for (const candidate of entries[0].result.ready) {
      const key = S.normalizeBranchName(candidate.name);
      const branches = [];

      const allReady = entries.every(function (entry) {
        const match = entry.result.ready.find(function (item) {
          return S.normalizeBranchName(item.name) === key;
        });

        if (!match) return false;
        branches.push(match.branch);
        return true;
      });

      if (allReady) {
        common.push({ name: candidate.name, branches: branches });
      }
    }

    return { status: "ok", ready: common };
  }

  /**
   * Label gabungan: kalau salah satu SKU hanya menyisakan stok terbatas,
   * tampilkan sisa terkecil karena itulah yang membatasi semua SKU.
   */
  function combinedBranchLabel(branches) {
    let minRemaining = -1;

    for (const branch of branches || []) {
      const type = String((branch && branch.type) || "").toUpperCase();
      if (type !== "TERSISA") continue;

      const remaining = S.parseRemainingCount(branch.text);
      if (remaining < 0) continue;
      if (minRemaining === -1 || remaining < minRemaining) {
        minRemaining = remaining;
      }
    }

    if (minRemaining >= 0) return "Sisa " + minRemaining;
    return branches && branches.length ? S.branchLabel(branches[0]) : "\u2014";
  }

  function buildBranchChip(text, fullName, detailText) {
    const chip = makeEl("span", "rw-chip");
    chip.appendChild(makeEl("span", "rw-chip-label", text));

    const close = makeEl("button", "rw-chip-close", "\u00d7");
    close.type = "button";
    close.title = "Sembunyikan " + fullName;
    close.setAttribute("aria-label", "Sembunyikan " + fullName);
    close.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      state.hiddenBranches.add(S.normalizeBranchName(fullName));
      renderStock();
    });
    chip.appendChild(close);

    chip.title = fullName + (detailText ? " \u2014 " + detailText : "");
    return chip;
  }

  function renderStock() {
    stockResult.innerHTML = "";
    copyStockBtn.disabled = true;
    state.stockText = "";

    if (!state.stockCheckedAt || !state.stockProducts.length) {
      setReadyBranchOptions([]);
      stockResult.textContent = state.stockProducts.length
        ? "Memproses..."
        : "Belum ada pengecekan. Klik Cek Stok.";
      return;
    }

    const products = state.stockProducts;
    const allSelected = selectedBranchNames();
    const hiddenCount = allSelected.filter(function (name) {
      return state.hiddenBranches.has(S.normalizeBranchName(name));
    }).length;

    if (hiddenCount) {
      const bar = makeEl("div", "rw-stock-hiddenbar");
      bar.appendChild(
        makeEl(
          "span",
          "rw-stock-hidden-label",
          hiddenCount + " cabang disembunyikan"
        )
      );

      const reset = makeEl("button", "rw-btn rw-btn-sm", "Tampilkan semua");
      reset.type = "button";
      reset.addEventListener("click", function () {
        state.hiddenBranches.clear();
        renderStock();
      });
      bar.appendChild(reset);
      stockResult.appendChild(bar);
    }

    const activeBranchNames = allSelected.filter(function (name) {
      return !state.hiddenBranches.has(S.normalizeBranchName(name));
    });

    const entries = products.map(function (product) {
      return { product: product, result: evaluateEntry(product, activeBranchNames) };
    });

    const combined = products.length > 1 ? combineEntryResults(entries) : null;

    let readyBranchNames = [];

    if (combined) {
      readyBranchNames =
        combined.status === "ok"
          ? combined.ready.map(function (ready) {
              return ready.name;
            })
          : [];
    } else if (entries.length && entries[0].result.status === "ok") {
      readyBranchNames = entries[0].result.ready.map(function (ready) {
        return ready.name;
      });
    }

    if (combined) {
      stockResult.appendChild(buildCombinedRow(products, combined));
    } else {
      for (const entry of entries) {
        const product = entry.product;
        const result = entry.result;

        const row = makeEl("div", "rw-stock-sku");
        const head = makeEl("div", "rw-stock-sku-head");

        head.appendChild(makeEl("span", "rw-stock-sku-name", product.sku));
        head.appendChild(makeEl("span", "rw-stock-qty", "\u00d7" + product.qty));
        row.appendChild(head);

        if (result.status === "pending") {
          row.appendChild(makeEl("div", "rw-stock-pending", "Memproses..."));
        } else if (result.status === "error") {
          row.appendChild(
            makeEl("div", "rw-stock-error", "Gagal: " + result.message)
          );
        } else if (result.status === "notfound") {
          row.appendChild(
            makeEl("div", "rw-stock-error", "SKU tidak ditemukan di JakartaNotebook.")
          );
        } else if (result.status === "inactive") {
          row.appendChild(
            makeEl("div", "rw-stock-error", "Produk nonaktif atau tanpa data stok.")
          );
        } else if (result.ready.length) {
          const list = makeEl("div", "rw-stock-branches");

          for (const ready of result.ready) {
            list.appendChild(
              buildBranchChip(
                S.branchShort(ready.name) +
                  " \u00b7 " +
                  S.branchLabel(ready.branch),
                ready.name,
                S.branchLabel(ready.branch)
              )
            );
          }

          row.appendChild(list);
        } else {
          row.appendChild(
            makeEl(
              "div",
              "rw-stock-none",
              "Tidak ada cabang ready untuk qty " + product.qty + "."
            )
          );
        }

        stockResult.appendChild(row);
      }
    }

    const time = makeEl(
      "div",
      "rw-stock-time",
      "Dicek " + formatCheckedAt(state.stockCheckedAt)
    );
    stockResult.appendChild(time);

    state.stockText = buildStockText(entries, combined);
    copyStockBtn.disabled = !state.stockText;

    setReadyBranchOptions(readyBranchNames);
  }

  function buildCombinedRow(products, combined) {
    const row = makeEl("div", "rw-stock-sku");
    const head = makeEl("div", "rw-stock-combined-head");

    head.appendChild(
      makeEl("span", "rw-stock-combined-label", "Cabang ready untuk semua SKU")
    );
    head.appendChild(
      makeEl("span", "rw-stock-qty", products.length + " SKU")
    );
    row.appendChild(head);

    row.appendChild(
      makeEl(
        "div",
        "rw-stock-sku-list",
        products
          .map(function (product) {
            return product.sku + " \u00d7" + product.qty;
          })
          .join(" \u00b7 ")
      )
    );

    if (combined.status === "pending") {
      row.appendChild(makeEl("div", "rw-stock-pending", "Memproses..."));
    } else if (combined.status === "blocked") {
      for (const entry of combined.failed) {
        row.appendChild(
          makeEl(
            "div",
            "rw-stock-error",
            entry.product.sku + ": " + stockStatusMessage(entry.result)
          )
        );
      }

      row.appendChild(
        makeEl(
          "div",
          "rw-stock-none",
          "Tidak ada cabang ready untuk semua SKU."
        )
      );
    } else if (combined.ready.length) {
      const list = makeEl("div", "rw-stock-branches");

      for (const ready of combined.ready) {
        const label = combinedBranchLabel(ready.branches);

        list.appendChild(
          buildBranchChip(
            S.branchShort(ready.name) + " \u00b7 " + label,
            ready.name,
            label
          )
        );
      }

      row.appendChild(list);
    } else {
      row.appendChild(
        makeEl(
          "div",
          "rw-stock-none",
          "Tidak ada cabang ready untuk semua SKU."
        )
      );
    }

    return row;
  }

  function buildStockText(entries, combined) {
    const lines = [];

    lines.push(
      "Stok JakartaNotebook \u2014 " + formatCheckedAt(state.stockCheckedAt)
    );

    lines.push("");

    if (combined) {
      lines.push(
        "Resi " +
          entries.length +
          " SKU: " +
          entries
            .map(function (entry) {
              return (
                entry.product.sku + " (" + entry.product.qty + ")"
              );
            })
            .join(", ")
      );

      if (combined.status === "ok") {
        lines.push(
          "Cabang ready semua SKU: " +
            (combined.ready.length
              ? combined.ready
                  .map(function (ready) {
                    return (
                      S.branchShort(ready.name) +
                      " (" +
                      combinedBranchLabel(ready.branches) +
                      ")"
                    );
                  })
                  .join(", ")
              : "tidak ada")
        );
      } else if (combined.status === "blocked") {
        for (const entry of combined.failed) {
          lines.push(
            entry.product.sku +
              ": " +
              stockStatusMessage(entry.result)
          );
        }
        lines.push("Cabang ready semua SKU: tidak ada");
      } else {
        lines.push("Memproses...");
      }

      return lines.join("\n");
    }

    for (const entry of entries) {
      const product = entry.product;
      const result = entry.result;
      const head = product.sku + " (" + product.qty + ")";

      if (result.status === "ok") {
        if (result.ready.length) {
          lines.push(
            head +
              ": " +
              result.ready
                .map(function (ready) {
                  return (
                    S.branchShort(ready.name) +
                    " (" +
                    S.branchLabel(ready.branch) +
                    ")"
                  );
                })
                .join(", ")
          );
        } else {
          lines.push(head + ": tidak ada cabang ready");
        }
      } else if (result.status === "notfound") {
        lines.push(head + ": SKU tidak ditemukan");
      } else if (result.status === "inactive") {
        lines.push(head + ": nonaktif / tanpa data stok");
      } else if (result.status === "error") {
        lines.push(head + ": gagal - " + result.message);
      } else {
        lines.push(head + ": memproses");
      }
    }

    return lines.join("\n");
  }

  function selectedBranchPhone() {
    const name = sendBranchSelect.value;
    if (!name) return "";
    return (state.branchConfig.phones && state.branchConfig.phones[name]) || "";
  }

  function renderSendHint() {
    const name = sendBranchSelect.value;

    if (!name) {
      sendHint.textContent = "";
      sendWaBtn.disabled = true;
      return;
    }

    const phone = selectedBranchPhone();

    if (phone) {
      sendHint.textContent = "Tujuan: " + S.normalizePhone(phone);
      sendWaBtn.disabled = state.sending;
    } else {
      sendHint.textContent =
        "Nomor WA cabang ini belum diatur di Pengaturan cabang.";
      sendWaBtn.disabled = true;
    }
  }

  function setSendResult(text, isError) {
    sendResultEl.textContent = text;
    sendResultEl.classList.toggle("error", !!isError);
  }

  function setReadyBranchOptions(names) {
    const unique = [];
    const seen = new Set();

    for (const name of names || []) {
      if (!name || seen.has(name)) continue;
      seen.add(name);
      unique.push(name);
    }

    const previous = sendBranchSelect.value;

    sendBranchSelect.innerHTML = "";

    for (const name of unique) {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = S.branchShort(name) + " \u00b7 " + name;
      sendBranchSelect.appendChild(option);
    }

    if (previous && unique.indexOf(previous) !== -1) {
      sendBranchSelect.value = previous;
    }

    const canSend = isBigSeller && unique.length > 0;
    sendArea.hidden = !canSend;

    if (canSend) {
      renderSendHint();
    } else {
      sendHint.textContent = "";
      sendWaBtn.disabled = true;
    }
  }

  async function onSendWhatsApp() {
    if (state.sending) return;

    if (!isBigSeller) {
      setSendResult("Kirim Pesan WA hanya tersedia di halaman BigSeller.", true);
      return;
    }

    const branchName = sendBranchSelect.value;
    if (!branchName) {
      setSendResult("Pilih cabang ready dulu.", true);
      return;
    }

    const phone = S.normalizePhone(selectedBranchPhone());
    if (!phone) {
      setSendResult(
        "Nomor WA cabang " +
          S.branchShort(branchName) +
          " belum diatur di Pengaturan cabang.",
        true
      );
      return;
    }

    const missingStore = validateStoreConfig();

    if (missingStore.length) {
      setSendResult(
        "Lengkapi Pengaturan Toko dulu: " + missingStore.join(", ") + ".",
        true
      );
      return;
    }

    const missingSend = validateSendConfig();

    if (missingSend.length) {
      setSendResult(
        "Lengkapi Pengaturan Kirim Pesan dulu: " + missingSend.join(", ") + ".",
        true
      );
      return;
    }

    const config = readSendFields();
    state.sendConfig = config;

    const messageText = preview.value.trim();
    if (!messageText) {
      setSendResult("Pesan kosong. Jalankan Ambil Data PDF dulu.", true);
      return;
    }

    if (!state.pdfUrl) {
      setSendResult("URL PDF belum ada. Klik Ambil Data PDF dulu.", true);
      return;
    }

    state.sending = true;
    sendWaBtn.disabled = true;
    setSendResult(
      "Mengirim ke " + S.branchShort(branchName) + " (" + phone + ")...",
      false
    );

    try {
      const response = await sendMessage({
        action: "sendWhatsApp",
        baseUrl: config.baseUrl,
        apiKey: config.apiKey,
        clientId: config.clientId,
        to: phone,
        message: messageText,
        mediaUrl: state.pdfUrl
      });

      if (!response || response.ok !== true) {
        throw new Error(
          (response && response.error) || "Gagal mengirim pesan."
        );
      }

      setSendResult(
        "Pesan terkirim ke " + S.branchShort(branchName) + ".",
        false
      );
      setStatus("Pesan WA terkirim ke " + S.branchShort(branchName) + ".");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal mengirim pesan.";
      setSendResult("Gagal: " + message, true);
      setStatus("Gagal kirim WA: " + message);
    } finally {
      state.sending = false;
      sendWaBtn.disabled = !selectedBranchPhone();
    }
  }

  async function onCheckStock() {
    if (state.checking) return;

    const products = collectOrderProducts();

    if (!products.length) {
      setStatus(
        "SKU belum terdeteksi. Jalankan Ambil Data PDF dulu atau isi bagian SKU Produk."
      );
      stockBox.open = true;
      state.stockProducts = [];
      state.stockResults = {};
      state.stockCheckedAt = 0;
      renderStock();
      stockResult.textContent = "SKU belum terdeteksi.";
      return;
    }

    const skus = products.map(function (product) {
      return product.sku;
    });

    state.stockProducts = products;
    state.stockResults = {};
    state.hiddenBranches = new Set();
    for (const sku of skus) state.stockResults[sku] = { pending: true };
    state.stockCheckedAt = 0;
    state.stockText = "";
    state.checking = true;

    checkBtn.disabled = true;
    stockBox.open = true;
    renderStock();
    setStatus("Cek stok " + skus.length + " SKU...");

    try {
      const response = await sendMessage({ action: "fetchStock", skus: skus });

      if (!response || response.ok !== true) {
        throw new Error(
          (response && response.error) || "Gagal mengambil stok."
        );
      }

      for (const sku of skus) {
        const raw = response.results && response.results[sku];
        const error = response.errors && response.errors[sku];

        if (raw) {
          state.stockResults[sku] = { raw: raw };
        } else if (error) {
          state.stockResults[sku] = { error: String(error) };
        } else {
          state.stockResults[sku] = {
            error: "Tidak ada respons untuk SKU ini."
          };
        }
      }

      state.stockCheckedAt = Date.now();
      renderStock();

      const failed = skus.filter(function (sku) {
        return state.stockResults[sku] && state.stockResults[sku].error;
      }).length;

      setStatus(
        failed
          ? "Cek stok selesai, " + failed + " SKU gagal."
          : "Cek stok selesai untuk " + skus.length + " SKU."
      );
    } catch (error) {
      console.error(error);
      const message =
        error instanceof Error ? error.message : "Gagal mengambil stok.";

      for (const sku of skus) {
        state.stockResults[sku] = { error: message };
      }

      state.stockCheckedAt = Date.now();
      renderStock();
      setStatus("Gagal cek stok: " + message);
    } finally {
      state.checking = false;
      checkBtn.disabled = false;
    }
  }

  const panel = createPanel();
  const extractBtn = panel.querySelector("#rw-extract");
  const checkBtn = panel.querySelector("#rw-check-stock");
  const copyBtn = panel.querySelector("#rw-copy");
  const copyStockBtn = panel.querySelector("#rw-copy-stock");
  const statusEl = panel.querySelector("#rw-status");
  const preview = panel.querySelector("#rw-preview");
  const stockBox = panel.querySelector("#rw-stock-box");
  const stockResult = panel.querySelector("#rw-stock-result");
  const storeBox = panel.querySelector("#rw-store-box");
  const storeNameInput = panel.querySelector("#rw-store-name");
  const phoneInput = panel.querySelector("#rw-phone");
  const emailInput = panel.querySelector("#rw-email");
  const configStatus = panel.querySelector("#rw-config-status");
  const branchGroups = panel.querySelector("#rw-branch-groups");
  const sendBox = panel.querySelector("#rw-send-box");
  const sendBaseInput = panel.querySelector("#rw-send-base");
  const sendApiKeyInput = panel.querySelector("#rw-send-api-key");
  const sendClientIdInput = panel.querySelector("#rw-send-client-id");
  const sendStatus = panel.querySelector("#rw-send-status");
  const sendArea = panel.querySelector("#rw-send-area");
  const sendBranchSelect = panel.querySelector("#rw-send-branch");
  const sendHint = panel.querySelector("#rw-send-hint");
  const sendWaBtn = panel.querySelector("#rw-send-wa");
  const sendResultEl = panel.querySelector("#rw-send-result");

  const setStatus = (text) => {
    statusEl.textContent = text;
  };

  extractBtn.addEventListener("click", async () => {
    try {
      if (storeConfigReady) await storeConfigReady;

      const missingStore = validateStoreConfig();
      if (missingStore.length) {
        setStatus(
          "Lengkapi Pengaturan Toko dulu: " + missingStore.join(", ") + "."
        );
        return;
      }

      extractBtn.disabled = true;
      copyBtn.disabled = true;
      state.pdfUrl = "";

      let url;

      if (isShopee) {
        setStatus("Cari blob PDF di halaman...");
        url = findBlobPdfUrl();
      } else if (isBigSeller) {
        setStatus("Ambil PDF dari halaman...");
        url = getPdfUrl();
      } else {
        throw new Error("Platform tidak dikenali.");
      }

      setStatus("Download PDF...");
      const buffer = await fetchPdfArrayBuffer(url);
      state.pdfUrl = url;

      setStatus("Baca teks PDF...");
      const text = await extractTextFromPdf(buffer, setStatus);

      const parsed = window.ResiParser.parseResiText(text);
      const msg = window.ResiParser.formatWhatsApp(parsed);

      state.parsed = parsed;
      state.previewDirty = false;
      state.lastMessage = msg;
      preview.value = msg;

      copyBtn.disabled = false;

      setStatus("Selesai. Cek hasil, lalu klik Cek Stok bila perlu.");
    } catch (err) {
      console.error(err);
      setStatus("Error: " + err.message);
    } finally {
      extractBtn.disabled = false;
    }
  });

  preview.addEventListener("input", () => {
    state.previewDirty = true;
    state.lastMessage = preview.value;
    copyBtn.disabled = !state.lastMessage.trim();
  });

  copyBtn.addEventListener("click", async () => {
    await copyText(preview.value);
    setStatus("Pesan tersalin.");
  });

  checkBtn.addEventListener("click", onCheckStock);

  copyStockBtn.addEventListener("click", async () => {
    if (!state.stockText) return;
    await copyText(state.stockText);
    setStatus("Hasil stok tersalin.");
  });

  branchGroups.addEventListener("change", async (event) => {
    if (!event.target || event.target.type !== "checkbox") return;

    const branches = [];
    for (const input of branchGroups.querySelectorAll(
      'input[type="checkbox"]'
    )) {
      if (input.checked) branches.push(input.value);
    }

    readBranchPhonesFromDom();

    state.branchConfig = S.normalizeBranchConfig({
      branches: branches,
      phones: state.branchConfig.phones
    });
    renderBranchSettings();
    await saveBranchConfig();

    if (state.stockCheckedAt) renderStock();
  });

  storeNameInput.addEventListener("input", scheduleStoreConfigSave);
  phoneInput.addEventListener("input", scheduleStoreConfigSave);
  emailInput.addEventListener("input", scheduleStoreConfigSave);

  sendBaseInput.addEventListener("input", scheduleSendConfigSave);
  sendApiKeyInput.addEventListener("input", scheduleSendConfigSave);
  sendClientIdInput.addEventListener("input", scheduleSendConfigSave);

  sendBranchSelect.addEventListener("change", renderSendHint);
  sendWaBtn.addEventListener("click", onSendWhatsApp);

  renderStoreFields(getDefaultStoreConfig());
  storeConfigReady = loadStoreConfig();

  renderSendFields(getDefaultSendConfig());
  loadSendConfig();

  renderBranchSettings();
  loadBranchConfig().then(() => {
    renderBranchSettings();
    if (state.stockCheckedAt) renderStock();
  });
})();

})();
