/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
/**
 * Content script halaman Kelola Pesanan Jakmall.
 *
 * - Menambahkan tombol "Cek Stok" + ringkasan pada setiap card pesanan.
 * - Menambahkan badge status pada setiap baris SKU.
 * - Popover detail cabang JakartaNotebook.
 * - Bar "Cek Semua" di atas daftar pesanan.
 *
 * Format SKU yang didukung:
 *   SKU: 7CTP1MWH
 *   5-7CTP1MWH                 -> qty 5, SKU 7CTP1MWH
 *   2-7RHXI7BK/7RHX3GBK        -> qty 2, bundle 2 SKU
 *   7CTP1MWH x5                 -> SKU + qty di belakang
 *
 * Hasil diambil lewat background.js (GraphQL JakartaNotebook) dan dicache
 * 30 menit per SKU, sama seperti Stockline.
 */
(() => {
  "use strict";

  const S = globalThis.JKMStock;
  if (!S) return;

  const CARD_SELECTOR = ".affmo__card-wrapper";
  const TARGET_ORIGINS = ["https://www.jakmall.com", "https://jakmall.com"];
  const TARGET_PATH = "/mitra/purchase-history";
  const BAR_ID = "jks-stock-bar";
  const POPOVER_ID = "jks-stock-popover";
  const TOAST_ID = "jks-stock-toast";
  const OWN_SELECTOR =
    '[class*="jks-"], #jks-stock-popover, #jks-stock-bar, #jks-stock-toast';
  const SKU_ROW_SELECTORS = [
    ".affmo__product-sku",
    '[class*="product-sku" i]',
    '[class*="productsku" i]',
  ];

  // SKU JakartaNotebook panjangnya 7-9 karakter. Token 4 karakter (mis. kode
  // status/qty) jangan sampai dianggap SKU.
  const SKU_PART_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{6,8}$/;

  const state = {
    config: S.normalizeConfig(null),
    results: new Map(),
    pending: new Set(),
    picks: new Map(),
    bulkBusy: false,
  };

  const livePicks = new Set();

  const SCAN_DEBOUNCE_MS = 150;
  const SCAN_MAX_WAIT_MS = 800;
  const WATCHDOG_MS = 1500;
  const HYDRATE_MAX_ATTEMPTS = 20;

  let popoverEl = null;
  let popoverContext = null;
  let popoverBound = false;
  let toastEl = null;
  let toastTimer = null;
  let observer = null;
  let scanTimer = null;
  let scanMaxTimer = null;
  let watchdogTimer = null;
  let hydrating = null;
  let hydrateAttempts = 0;
  let hydrated = false;
  let scanning = false;

  /* ------------------------------------------------------------------ */
  /* Helper umum                                                        */
  /* ------------------------------------------------------------------ */

  function normalize(text) {
    return String(text == null ? "" : text)
      .replace(/\s+/g, " ")
      .trim();
  }

  function setText(el, value) {
    const text = String(value == null ? "" : value);
    if (el.textContent !== text) el.textContent = text;
  }

  function setClass(el, value) {
    if (el.className !== value) el.className = value;
  }

  function h(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function stopEvent(event) {
    event.preventDefault();
    event.stopPropagation();
  }

  function isTargetPage() {
    const path = location.pathname.replace(/\/+$/, "");
    if (TARGET_ORIGINS.indexOf(location.origin) < 0) return false;
    if (path !== TARGET_PATH && !path.startsWith(TARGET_PATH + "/")) return false;
    return !path.startsWith(TARGET_PATH + "/payment");
  }

  function isOwnNode(node) {
    const el =
      node && node.nodeType === 1 ? node : node ? node.parentElement : null;
    if (!el || !el.closest) return false;
    return !!el.closest(OWN_SELECTOR);
  }

  function textWithoutOwn(root) {
    if (!root) return "";

    let output = "";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();

    while (node) {
      const parent = node.parentElement;
      if (parent && !parent.closest(OWN_SELECTOR)) {
        output += node.nodeValue + " ";
      }
      node = walker.nextNode();
    }

    return normalize(output);
  }

  /* ------------------------------------------------------------------ */
  /* Parsing SKU                                                        */
  /* ------------------------------------------------------------------ */

  /**
   * Ubah satu potongan teks menjadi daftar SKU.
   * - Buang prefix qty: "5-", "2 x", "1."
   * - Buang suffix qty: "x5", "(5)"
   * - Pecah bundle: "7RHXI7BK/7RHX3GBK"
   */
  function parseSkuParts(raw, requireMixed) {
    let token = normalize(raw);
    if (!token) return [];

    token = token.replace(/^[\s:ï¼š#]+/, "");
    token = token.replace(/\s*[xX]\s*\d+\s*$/, "");
    token = token.replace(/\s*\(\s*\d+\s*\)\s*$/, "");
    token = token.replace(/^\d+\s*(?:[-â€“â€”)]|\.)\s*/, "");
    token = token.replace(/^\d+\s*[xX]\s*/, "");
    token = token.replace(/[),.;]+$/, "");

    const rawParts = token.split(/[/,;|]+/);
    const parts = [];

    for (const rawPart of rawParts) {
      const part = rawPart.trim().replace(/^[-â€“â€”]+|[-â€“â€”]+$/g, "");
      if (!SKU_PART_PATTERN.test(part)) continue;
      if (requireMixed && !(/[A-Za-z]/.test(part) && /\d/.test(part))) continue;
      parts.push(S.normalizeSku(part));
    }

    return S.uniqueSkus(parts);
  }

  function parseSkuText(text, options) {
    const value = normalize(text);
    if (!value) return [];

    const labeled = value.match(
      /(?:^|[^A-Za-z0-9])(?:SKU|KODE(?:\s+PRODUK)?)\s*[:#]?\s*([^\s|]+)/i
    );

    if (labeled) return parseSkuParts(labeled[1], false);

    if (!options || !options.allowBare) return [];

    return parseSkuParts(value, true);
  }

  function skuFromContainer(el) {
    if (!el) return [];

    const direct = parseSkuText(textWithoutOwn(el), {
      allowBare: true,
      requireMixed: false,
    });
    if (direct.length) return direct;

    for (const child of el.children) {
      if (isOwnNode(child)) continue;
      const parts = parseSkuText(textWithoutOwn(child), {
        allowBare: true,
        requireMixed: false,
      });
      if (parts.length) return parts;
    }

    return [];
  }

  function getSkuScope(card) {
    return (
      card.querySelector(
        '.affmo__card-body, .affmo__card-content, [class*="card-body" i], [class*="card-content" i]'
      ) || card
    );
  }

  function pickSkuRows(scope) {
    for (const selector of SKU_ROW_SELECTORS) {
      const rows = Array.from(scope.querySelectorAll(selector)).filter(
        (el) => !isOwnNode(el)
      );
      if (rows.length) return rows;
    }

    const rows = [];
    for (const el of scope.querySelectorAll('[class*="sku" i]')) {
      if (isOwnNode(el)) continue;
      if (el.querySelector('[class*="sku" i]')) continue;
      if (normalize(textWithoutOwn(el)).length > 120) continue;
      rows.push(el);
    }

    return rows;
  }

  function conflictsWithTargets(targets, el) {
    for (const target of targets) {
      if (target.el === el) return true;
      if (target.el.contains(el) || el.contains(target.el)) return true;
    }
    return false;
  }

  function pushTarget(targets, seen, el, parts) {
    if (!el || seen.has(el)) return;
    if (conflictsWithTargets(targets, el)) return;
    const unique = S.uniqueSkus(parts);
    if (!unique.length) return;
    seen.add(el);
    targets.push({
      el: el,
      parts: unique,
      key: unique.join("/"),
    });
  }

  function findProductBlock(row, card) {
    const scope = getSkuScope(card);
    let el = row;

    while (el && el.parentElement && el.parentElement !== scope) {
      el = el.parentElement;
      if (!scope.contains(el)) return row.parentElement || row;
    }

    return el && scope.contains(el) ? el : row.parentElement || row;
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;

    if (typeof el.getClientRects === "function" && el.getClientRects().length) {
      return true;
    }

    // Fallback untuk lingkungan tanpa layout (mis. jsdom): periksa style.
    const doc = el.ownerDocument;
    const view = doc && doc.defaultView;
    if (!view || typeof view.getComputedStyle !== "function") return true;

    let node = el;
    while (node && node.nodeType === 1) {
      const style = view.getComputedStyle(node);
      if (!style) break;
      if (style.display === "none" || style.visibility === "hidden") {
        return false;
      }
      node = node.parentElement;
    }

    return true;
  }

  function collectSkuTargets(card) {
    const scope = getSkuScope(card);
    const targets = [];
    const seen = new Set();

    // 1. Baris ber-class SKU (paling akurat).
    for (const row of pickSkuRows(scope)) {
      const parts = skuFromContainer(row);
      if (parts.length) pushTarget(targets, seen, row, parts);
    }

    // 2. Label SKU/KODE di elemen daun, nilai bisa di elemen sebelah.
    for (const el of scope.querySelectorAll("div, span, p, small, b, strong, td")) {
      if (el.children.length) continue;
      if (isOwnNode(el)) continue;

      const text = textWithoutOwn(el);

      if (/^(?:SKU|KODE(?:\s+PRODUK)?)\s*[:#]?$/i.test(text)) {
        const sibling = el.nextElementSibling;
        if (sibling && !isOwnNode(sibling)) {
          const parts = parseSkuText(textWithoutOwn(sibling), {
            allowBare: true,
          });
          if (parts.length) pushTarget(targets, seen, el.parentElement || el, parts);
        }
        continue;
      }

      if (!/^(?:SKU|KODE)\b/i.test(text)) continue;

      const parts = parseSkuText(text, { allowBare: true });
      if (parts.length) pushTarget(targets, seen, el.parentElement || el, parts);
    }

    // 3. Cadangan terakhir: token SKU tanpa label di area produk.
    const header = getOwnHeader(card);
    const scopedToBody = scope !== card;
    const noiseSelector =
      '[class*="resi" i], [class*="tracking" i], [class*="invoice" i], [class*="awb" i], [class*="order-id" i], [class*="orderNumber" i]';

    for (const el of scope.querySelectorAll(
      "div, span, p, small, b, strong, td"
    )) {
      if (isOwnNode(el)) continue;
      if (header && header.contains(el)) continue;
      if (el.closest(noiseSelector)) continue;

      const inProduct = el.closest('[class*="product" i], [class*="item" i]');
      if (!inProduct && !scopedToBody) continue;

      const text = textWithoutOwn(el);
      if (!text || text.length > 60) continue;

      // Hanya token kapital (SKU JakartaNotebook), bukan nama produk.
      const probe = text
        .replace(/^\d+\s*(?:[-â€“â€”)]|\.)\s*/, "")
        .replace(/\s*[xX]\s*\d+\s*$/, "");
      if (/[a-z]/.test(probe)) continue;
      if (!/[A-Z]/.test(probe) || !/\d/.test(probe)) continue;

      const parts = parseSkuText(text, { allowBare: true });
      if (parts.length) pushTarget(targets, seen, el, parts);
    }

    for (const target of targets) {
      target.block = findProductBlock(target.el, card);
      target.visible = isVisible(target.block);
    }

    return targets;
  }

  /* ------------------------------------------------------------------ */
  /* Status per SKU                                                     */
  /* ------------------------------------------------------------------ */

  function fromRaw(raw) {
    if (!raw || typeof raw !== "object") return null;

    const evaluated = S.evaluateStatus(raw, state.config);
    return {
      raw: raw,
      status: evaluated.status,
      branches: Array.isArray(raw.branches) ? raw.branches : [],
      checkedAt: raw.checkedAt || 0,
    };
  }

  function statusKey(status) {
    if (status === "AVAILABLE") return "available";
    if (status === "OUT_OF_STOCK") return "out";
    return "inactive";
  }

  /**
   * Cabang target yang tersedia beserta sisa stoknya. Untuk bundle, hanya
   * cabang yang tersedia di SEMUA SKU (irisan) yang ditampilkan, dengan sisa
   * terkecil di antara SKU. `remaining` null berarti cabang TERSEDIA.
   */
  function availableBranchInfos(entries) {
    const cfg = state.config;

    const maps = entries.map(function (entry) {
      const result = entry.result;
      const available = new Map();
      if (!result || result.error) return available;

      const branches = Array.isArray(result.branches) ? result.branches : [];
      for (const name of cfg.branches) {
        const key = S.normalizeBranchName(name);
        const branch = branches.find(function (item) {
          return S.normalizeBranchName(item.name) === key;
        });
        if (branch && S.isBranchAvailable(branch, 1)) {
          available.set(key, S.branchRemainingQty(branch));
        }
      }
      return available;
    });

    if (!maps.length) return [];

    return cfg.branches
      .filter(function (name) {
        const key = S.normalizeBranchName(name);
        return maps.every(function (map) {
          return map.has(key);
        });
      })
      .map(function (name) {
        const key = S.normalizeBranchName(name);
        let remaining = null;

        for (const map of maps) {
          const qty = map.get(key);
          if (qty == null) continue;
          if (remaining == null || qty < remaining) remaining = qty;
        }

        return {
          name: name,
          short: S.branchShort(name),
          remaining: remaining,
        };
      });
  }

  /** Teks badge cabang: "GDO \u00b7 sisa 3" atau "GDO". */
  function branchStockText(info) {
    return info.remaining == null
      ? info.short
      : info.short + " \u00b7 sisa " + info.remaining;
  }

  /**
   * Status satu baris SKU. Satu baris bisa berisi beberapa SKU bundle
   * (dipisah "/"); semua bagian harus tersedia agar dianggap tersedia.
   */
  function getTargetView(target) {
    const parts = target.parts;

    if (
      parts.some(function (part) {
        return state.pending.has(part);
      })
    ) {
      return {
        key: "pending",
        label: "Memeriksa\u2026",
        detail: "Sedang mengambil stok.",
        entries: parts.map(function (part) {
          return { sku: part, result: state.results.get(part) };
        }),
      };
    }

    const entries = [];
    for (const part of parts) {
      const result = state.results.get(part);
      if (!result) return null;
      entries.push({ sku: part, result: result });
    }

    const errored = entries.find(function (entry) {
      return entry.result && entry.result.error;
    });
    if (errored) {
      return {
        key: "error",
        label: "Gagal",
        detail: errored.result.error,
        entries: entries,
      };
    }

    const statuses = entries.map(function (entry) {
      return entry.result.status;
    });

    let status;
    if (statuses.indexOf("NONAKTIF") >= 0) status = "NONAKTIF";
    else if (
      statuses.every(function (value) {
        return value === "AVAILABLE";
      })
    ) {
      status = "AVAILABLE";
    } else {
      status = "OUT_OF_STOCK";
    }

    const availableCount = statuses.filter(function (value) {
      return value === "AVAILABLE";
    }).length;

    const infos = status === "AVAILABLE" ? availableBranchInfos(entries) : [];
    const shownInfos = infos.slice(0, 2);
    const label =
      status === "AVAILABLE" && infos.length
        ? shownInfos.map(branchStockText).join(", ") +
          (infos.length > shownInfos.length
            ? " +" + (infos.length - shownInfos.length)
            : "")
        : S.statusLabel(status);

    const checkedAt = entries[0].result.checkedAt || 0;
    const stale = checkedAt > 0 && Date.now() - checkedAt > S.CACHE_TTL_MS;

    let detail;
    if (status === "AVAILABLE" && infos.length) {
      detail = "Tersedia di " + infos.map(branchStockText).join(", ");
    } else if (parts.length > 1) {
      detail = availableCount + "/" + parts.length + " SKU tersedia";
    } else {
      detail = "Dicek " + S.formatAge(checkedAt);
    }

    if (stale && detail.indexOf("Dicek") !== 0) {
      detail += " \u00b7 cache " + S.formatAge(checkedAt);
    }

    return {
      key: statusKey(status),
      label: label,
      detail: detail,
      status: status,
      stale: stale,
      entries: entries,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Pilihan cabang manual                                              */
  /* ------------------------------------------------------------------ */

  function normalizePickMap(value) {
    const map = new Map();
    if (!value || typeof value !== "object" || Array.isArray(value)) return map;

    for (const key of Object.keys(value)) {
      const entry = value[key];
      if (!key || !entry) continue;

      const branch =
        typeof entry === "string"
          ? entry
          : typeof entry.branch === "string"
            ? entry.branch
            : "";

      if (!branch) continue;
      map.set(key, { branch: branch, at: Number(entry.at) || 0 });
    }

    return map;
  }

  function picksToObject(map) {
    const out = {};
    for (const [key, entry] of map) {
      if (!entry || !entry.branch) continue;
      out[key] = { branch: entry.branch, at: entry.at || Date.now() };
    }
    return out;
  }

  function persistPicks() {
    try {
      chrome.storage.local.set({ [S.PICKS_KEY]: picksToObject(state.picks) });
    } catch (_) {
      // Gagal menyimpan tidak membatalkan pilihan di halaman ini.
    }
  }

  function getPick(key) {
    const entry = state.picks.get(key);
    return entry && entry.branch ? entry : null;
  }

  function setPick(key, branch) {
    if (!key || !branch) return;
    state.picks.set(key, { branch: String(branch), at: Date.now() });
    persistPicks();
    scan();
  }

  function clearPick(key) {
    if (!state.picks.delete(key)) return;
    persistPicks();
    scan();
  }

  function getCardKey(card) {
    const header = getOwnHeader(card);
    const codeEl = header ? header.querySelector(".affmo__card-code") : null;
    const text = normalize(
      codeEl ? codeEl.textContent : header ? header.textContent : ""
    );
    const match = text.match(/[A-Za-z0-9][A-Za-z0-9_-]{5,}/);
    if (match) return "card:" + match[0].toUpperCase();

    let hash = 0;
    const raw = normalize(textWithoutOwn(card)).slice(0, 160);
    for (let i = 0; i < raw.length; i++) {
      hash = (hash * 31 + raw.charCodeAt(i)) | 0;
    }
    return "card:" + Math.abs(hash).toString(36);
  }

  /**
   * Status satu cabang untuk satu baris (bisa bundle). "on" = tersedia di
   * semua SKU, "part" = sebagian, "off" = tidak tersedia, "none" = belum ada
   * data, "manual" = penanda manual tanpa SKU.
   */
  function branchStateForParts(parts, branchName) {
    if (!parts || !parts.length) {
      return { key: "manual", label: "\u2014" };
    }

    const wanted = S.normalizeBranchName(branchName);
    let dataCount = 0;
    let available = 0;
    let remaining = null;
    let fallback = "";

    for (const part of parts) {
      const result = state.results.get(part);
      if (!result || result.error) continue;
      dataCount += 1;

      const branch = (result.branches || []).find(function (item) {
        return S.normalizeBranchName(item.name) === wanted;
      });

      if (!branch) continue;
      if (!fallback) fallback = S.branchLabel(branch);

      if (!S.isBranchAvailable(branch, 1)) continue;
      available += 1;

      const qty = S.branchRemainingQty(branch);
      if (qty != null && (remaining == null || qty < remaining)) {
        remaining = qty;
      }
    }

    if (!dataCount) return { key: "none", label: "\u2014" };
    if (available === parts.length) {
      return {
        key: "on",
        label: remaining != null ? "Sisa " + remaining : fallback || "Tersedia",
      };
    }
    if (available > 0) {
      return { key: "part", label: available + "/" + parts.length };
    }
    return { key: "off", label: fallback || "Habis" };
  }

  function pickStatus(target, pick) {
    if (!pick) return "none";
    return branchStateForParts(target.parts, pick.branch).key;
  }

  /* ------------------------------------------------------------------ */
  /* UI card                                                            */
  /* ------------------------------------------------------------------ */

  function getOwnHeader(card) {
    const inner = card.firstElementChild;
    if (!inner || !inner.classList.contains("affmo__card-inner")) {
      return card.querySelector(".affmo__card-header");
    }

    for (const child of inner.children) {
      if (child.classList.contains("affmo__card-header")) return child;
    }

    return card.querySelector(".affmo__card-header");
  }

  function ensureControls(card) {
    const header = getOwnHeader(card);
    if (!header) return null;

    const existing = header.querySelector(".jks-card-controls");
    if (existing) return existing;

    const controls = h("div", "jks-card-controls");

    const checkButton = h("button", "jks-check-btn", "Cek Stok");
    checkButton.type = "button";
    checkButton.addEventListener("mousedown", stopEvent);
    checkButton.addEventListener("click", (event) => {
      stopEvent(event);
      onCardCheck(card);
    });

    const summary = h("button", "jks-summary jks-summary--idle", "Belum dicek");
    summary.type = "button";
    summary.hidden = true;
    summary.addEventListener("mousedown", stopEvent);
    summary.addEventListener("click", (event) => {
      stopEvent(event);
      openCardPopover(summary, card);
    });

    controls.append(checkButton, summary);

    const top = header.querySelector(".affmo__header-top");
    if (top) top.appendChild(controls);
    else header.appendChild(controls);

    return controls;
  }

  function buildPickRow(key) {
    const row = h("div", "jks-pick");
    row.dataset.jksKey = key;

    const label = h("span", "jks-pick-label", "");
    label.hidden = true;

    const button = h("button", "jks-pick-btn jks-pick-btn--empty", "");
    button.type = "button";
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("mousedown", stopEvent);
    button.addEventListener("click", (event) => {
      stopEvent(event);
      openPickPopover(button, key);
    });

    const clear = h("button", "jks-pick-clear", "\u00d7");
    clear.type = "button";
    clear.hidden = true;
    clear.title = "Hapus penanda cabang";
    clear.setAttribute("aria-label", "Hapus penanda cabang");
    clear.addEventListener("mousedown", stopEvent);
    clear.addEventListener("click", (event) => {
      stopEvent(event);
      clearPick(key);
    });

    const hint = h("span", "jks-pick-hint", "");
    hint.hidden = true;

    row.append(label, button, clear, hint);
    return row;
  }

  function updatePickRow(row, item) {
    const label = row.querySelector(".jks-pick-label");
    const button = row.querySelector(".jks-pick-btn");
    const clear = row.querySelector(".jks-pick-clear");
    const hint = row.querySelector(".jks-pick-hint");

    if (!label || !button || !clear || !hint) return;

    livePicks.add(row);

    const signature = [
      item.label || "",
      item.pick || "",
      item.pickLabel || "",
      item.status || "",
      item.hint || "",
      item.title || "",
    ].join("\u0001");

    if (row.dataset.jksSig === signature) return;
    row.dataset.jksSig = signature;

    label.hidden = !item.label;
    setText(label, item.label || "");

    if (item.pick) {
      const status = item.status || "none";

      setClass(
        button,
        "jks-pick-btn jks-pick-btn--picked jks-pick-btn--" + status
      );
      button.setAttribute("aria-pressed", "true");
      while (button.firstChild) button.removeChild(button.firstChild);

      button.append(
        h("span", "jks-pick-dot jks-pick-dot--" + status, ""),
        h(
          "span",
          "jks-pick-code",
          item.pickLabel || S.branchShort(item.pick)
        ),
        h("span", "jks-pick-caret", "\u25be")
      );
      clear.hidden = false;
    } else {
      setClass(button, "jks-pick-btn jks-pick-btn--empty");
      button.setAttribute("aria-pressed", "false");
      setText(button, "+ Pilih cabang");
      clear.hidden = true;
    }

    hint.hidden = !item.hint;
    setText(hint, item.hint || "");

    const title = item.title
      ? item.title
      : item.pick
        ? "Klik untuk ganti cabang order"
        : "Klik untuk memilih cabang order";
    if (button.title !== title) button.title = title;
  }

  function buildPickItem(target, showLabel) {
    const key = target.key;
    const pick = getPick(key);
    const view = getTargetView(target);

    let hint = "";
    let status = "none";
    let pickLabel = "";

    if (pick) {
      status = pickStatus(target, pick);
      const branch = branchStateForParts(target.parts, pick.branch);
      pickLabel = S.branchShort(pick.branch);

      if (status === "on" && branch.label && branch.label !== "Tersedia") {
        pickLabel += " \u00b7 " + branch.label.toLowerCase();
      }

      if (status === "off") hint = "Stok habis";
      else if (status === "part") hint = branch.label + " tersedia";
      else if (status === "none") hint = "Tanpa data";
    } else if (view) {
      if (view.status === "AVAILABLE") {
        const infos = availableBranchInfos(view.entries || []);
        if (infos.length) {
          const shown = infos.slice(0, 2).map(branchStockText);
          hint =
            shown.join(", ") +
            (infos.length > shown.length
              ? " +" + (infos.length - shown.length)
              : "");
        } else {
          hint = "Tersedia";
        }
      } else if (view.key === "pending") {
        hint = "Memeriksa\u2026";
      } else if (view.key === "error") {
        hint = "Data gagal";
      } else if (view.status === "OUT_OF_STOCK") {
        hint = "Stok habis";
      } else if (view.status === "NONAKTIF") {
        hint = "Nonaktif";
      }
    } else {
      hint = "Belum dicek";
    }

    return {
      key: key,
      label: showLabel ? key : "",
      pick: pick ? pick.branch : "",
      pickLabel: pickLabel,
      status: status,
      hint: hint,
      title: view && view.detail ? view.detail : "",
    };
  }

  function buildManualItem(key) {
    const pick = getPick(key);

    return {
      key: key,
      label: "Cabang order",
      pick: pick ? pick.branch : "",
      status: "manual",
      hint: pick ? "" : "Tanpa data stok",
      title: pick
        ? "Klik untuk ganti cabang order"
        : "Tandai cabang order manual untuk pesanan ini",
    };
  }

  function ensurePickArea(block) {
    for (const child of block.children) {
      if (child.classList && child.classList.contains("jks-pick-area")) {
        return child;
      }
    }

    const area = h("div", "jks-pick-area");
    block.appendChild(area);
    return area;
  }

  function syncPickRows(area, items) {
    const wanted = new Set();

    for (const item of items) {
      wanted.add(item.key);

      let row = null;
      for (const child of area.children) {
        if (
          child.classList &&
          child.classList.contains("jks-pick") &&
          child.dataset.jksKey === item.key
        ) {
          row = child;
          break;
        }
      }

      if (!row) {
        row = buildPickRow(item.key);
        area.appendChild(row);
      }

      updatePickRow(row, item);
    }

    for (const child of Array.from(area.children)) {
      if (
        child.classList &&
        child.classList.contains("jks-pick") &&
        !wanted.has(child.dataset.jksKey)
      ) {
        child.remove();
      }
    }
  }

  function buildHiddenPanel() {
    const panel = h("div", "jks-hidden-skus");
    panel.append(h("div", "jks-hidden-head"), h("div", "jks-hidden-list"));
    return panel;
  }

  function buildHiddenCheck(key) {
    const button = h("button", "jks-hidden-check", "Cek");
    button.type = "button";
    button.addEventListener("mousedown", stopEvent);
    button.addEventListener("click", (event) => {
      stopEvent(event);
      const parts = key.split("/").filter(Boolean);
      if (parts.length) checkSkus(parts, true);
    });
    return button;
  }

  function buildHiddenRow(key) {
    const row = h("div", "jks-hidden-row");
    row.dataset.jksKey = key;
    row.append(
      h("span", "jks-hidden-sku", key),
      h("span", "jks-hidden-chip jks-chip jks-chip--idle", "Belum dicek"),
      buildPickRow(key),
      buildHiddenCheck(key)
    );
    return row;
  }

  function syncHiddenPanel(panel, targets) {
    const head = panel.querySelector(".jks-hidden-head");
    const list = panel.querySelector(".jks-hidden-list");
    if (!head || !list) return;

    setText(head, "SKU lain di pesanan ini \u00b7 " + targets.length);

    const wanted = new Set();

    for (const target of targets) {
      wanted.add(target.key);

      let row = null;
      for (const child of list.children) {
        if (child.dataset && child.dataset.jksKey === target.key) {
          row = child;
          break;
        }
      }

      if (!row) {
        row = buildHiddenRow(target.key);
        list.appendChild(row);
      }

      const view = getTargetView(target);
      const chip = row.querySelector(".jks-hidden-chip");
      if (chip) {
        const chipLabel = view ? view.label : "Belum dicek";

        setClass(
          chip,
          "jks-hidden-chip jks-chip jks-chip--" + (view ? view.key : "idle")
        );
        setText(chip, chipLabel);
      }

      const check = row.querySelector(".jks-hidden-check");
      if (check) {
        const busy = target.parts.some(function (part) {
          return state.pending.has(part);
        });
        check.disabled = busy;
        setText(check, busy ? "Memeriksa\u2026" : "Cek");
      }

      const pickRow = row.querySelector(".jks-pick");
      if (pickRow) updatePickRow(pickRow, buildPickItem(target, false));
    }

    for (const child of Array.from(list.children)) {
      if (child.dataset && !wanted.has(child.dataset.jksKey)) child.remove();
    }
  }

  function buildCardManual() {
    const wrap = h("div", "jks-card-manual");
    wrap.append(h("span", "jks-card-manual-title", "Penanda cabang"));
    return wrap;
  }

  function syncCardManual(wrap, key) {
    let row = null;
    for (const child of wrap.children) {
      if (child.classList && child.classList.contains("jks-pick")) {
        row = child;
        break;
      }
    }

    if (!row || row.dataset.jksKey !== key) {
      if (row) row.remove();
      row = buildPickRow(key);
      wrap.appendChild(row);
    }

    updatePickRow(row, buildManualItem(key));
  }

  function renderCardPicks(card, targets) {
    const scope = getSkuScope(card);
    const visible = [];
    const hidden = [];

    for (const target of targets) {
      if (target.visible === false) hidden.push(target);
      else visible.push(target);
    }

    const groups = new Map();
    for (const target of visible) {
      const block =
        target.block || (target.el && target.el.parentElement) || scope;
      if (!groups.has(block)) groups.set(block, []);
      groups.get(block).push(target);
    }

    const usedAreas = new Set();
    for (const entry of groups) {
      const block = entry[0];
      const list = entry[1];
      const area = ensurePickArea(block);
      usedAreas.add(area);

      syncPickRows(
        area,
        list.map(function (target) {
          return buildPickItem(target, list.length > 1);
        })
      );
    }

    for (const area of Array.from(card.querySelectorAll(".jks-pick-area"))) {
      if (!usedAreas.has(area)) area.remove();
    }

    const oldPanel = card.querySelector(".jks-hidden-skus");
    if (hidden.length) {
      const panel = oldPanel || buildHiddenPanel();
      if (!oldPanel) scope.appendChild(panel);
      syncHiddenPanel(panel, hidden);
    } else if (oldPanel) {
      oldPanel.remove();
    }

    const manual = card.querySelector(".jks-card-manual");
    if (!targets.length) {
      const wrap = manual || buildCardManual();
      if (!manual) scope.appendChild(wrap);
      syncCardManual(wrap, getCardKey(card));
    } else if (manual) {
      manual.remove();
    }
  }

  function cleanupPickOrphans() {
    for (const row of document.querySelectorAll(".jks-pick")) {
      if (!livePicks.has(row)) row.remove();
    }

    for (const area of document.querySelectorAll(".jks-pick-area")) {
      if (!area.children.length) area.remove();
    }
  }

  function summarizeCard(targets, views) {
    const counts = {
      available: 0,
      out: 0,
      inactive: 0,
      error: 0,
      pending: 0,
    };
    let known = 0;
    const seen = new Set();

    for (const target of targets) {
      if (seen.has(target.key)) continue;
      seen.add(target.key);

      const view = views.get(target.key);
      if (!view) continue;

      known += 1;
      if (counts[view.key] != null) counts[view.key] += 1;
    }

    const hasData = counts.available + counts.out + counts.inactive > 0;

    if (known === 0 && targets.length === 0) {
      return {
        kind: "error",
        label: "SKU tak terdeteksi",
        title: "Baris SKU tidak ditemukan di card ini",
        hasData: false,
        hasError: false,
        busy: false,
      };
    }

    if (known === 0) {
      return {
        kind: "idle",
        label: "Belum dicek",
        title: "Klik Cek Stok untuk memeriksa stok SKU di pesanan ini",
        hasData: false,
        hasError: false,
        busy: false,
      };
    }

    if (counts.pending > 0 && !hasData && counts.error === 0) {
      return {
        kind: "busy",
        label: "Memeriksa\u2026",
        title: "Sedang mengambil stok",
        hasData: false,
        hasError: false,
        busy: true,
      };
    }

    const parts = [];
    if (counts.available) parts.push(counts.available + " siap");
    if (counts.out) parts.push(counts.out + " habis");
    if (counts.inactive) parts.push(counts.inactive + " nonaktif");
    if (counts.error) parts.push(counts.error + " gagal");
    if (counts.pending) parts.push("memeriksa\u2026");

    const kind =
      counts.pending > 0 && !hasData
        ? "busy"
        : counts.error > 0 && !hasData
          ? "error"
          : counts.out > 0
            ? "warn"
            : counts.available > 0
              ? "ok"
              : "warn";

    return {
      kind: kind,
      label: parts.join(" \u00b7 ") || "Belum dicek",
      title: "Ringkasan stok pesanan",
      hasData: hasData,
      hasError: counts.error > 0,
      busy: counts.pending > 0,
    };
  }

  function renderCard(card, targets) {
    const controls = ensureControls(card);
    const views = new Map();

    for (const target of targets) {
      views.set(target.key, getTargetView(target));
    }

    if (!controls) return;

    const summary = summarizeCard(targets, views);
    const checkButton = controls.querySelector(".jks-check-btn");
    const summaryEl = controls.querySelector(".jks-summary");

    if (checkButton) {
      const label =
        state.bulkBusy || summary.busy
          ? "Memeriksa\u2026"
          : summary.hasData
            ? "Cek Ulang"
            : summary.hasError
              ? "Coba Lagi"
              : "Cek Stok";

      setText(checkButton, label);
      checkButton.disabled = state.bulkBusy || summary.busy;
    }

    if (summaryEl) {
      const showSummary =
        summary.hasData ||
        summary.hasError ||
        summary.busy ||
        (targets.length === 0 && !state.bulkBusy);

      summaryEl.hidden = !showSummary;
      setClass(summaryEl, "jks-summary jks-summary--" + summary.kind);
      setText(summaryEl, summary.label);
      if (summaryEl.title !== summary.title) summaryEl.title = summary.title;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Bar aksi di atas daftar                                            */
  /* ------------------------------------------------------------------ */

  function buildBar() {
    const bar = h("div", "jks-bar");
    bar.id = BAR_ID;

    const left = h("div", "jks-bar-left");
    left.append(
      h("span", "jks-bar-title", "Cek stok JakartaNotebook"),
      h("span", "jks-bar-count", "")
    );

    const right = h("div", "jks-bar-right");
    const button = h("button", "jks-bar-button", "Cek Semua");
    button.id = "jks-bar-check";
    button.type = "button";
    button.addEventListener("click", (event) => {
      stopEvent(event);
      checkAllCards();
    });
    right.appendChild(button);

    bar.append(left, right);
    return bar;
  }

  function ensureBar() {
    let bar = document.getElementById(BAR_ID);
    if (!bar) bar = buildBar();

    const list = document.getElementById("affmo-order-list");
    const firstCard = document.querySelector(CARD_SELECTOR);
    const anchor = list || firstCard;
    const parent = anchor ? anchor.parentElement : null;

    if (!parent) {
      bar.hidden = true;
      return bar;
    }

    // Jangan berebut posisi dengan bar ekstensi lain (mis. Jakmall Order
    // Copier): cukup berada di parent yang sama dan di atas daftar. Syarat
    // "harus tepat bersebelahan sebelumnya" membuat kedua bar saling
    // mendorong terus-menerus (atas-bawah).
    const beforeAnchor =
      bar.parentElement === parent &&
      (bar.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING) !==
        0;

    if (!beforeAnchor) {
      parent.insertBefore(bar, anchor);
    }

    return bar;
  }
  function updateBar(targetsByCard) {
    const bar = document.getElementById(BAR_ID);
    if (!bar) return;

    const cards = document.querySelectorAll(CARD_SELECTOR);
    const skus = new Set();

    if (targetsByCard) {
      for (const targets of targetsByCard.values()) {
        for (const target of targets) {
          for (const part of target.parts) skus.add(part);
        }
      }
    } else {
      for (const card of cards) {
        for (const target of collectSkuTargets(card)) {
          for (const part of target.parts) skus.add(part);
        }
      }
    }

    bar.hidden = cards.length === 0;

    const count = bar.querySelector(".jks-bar-count");
    if (count) {
      setText(
        count,
        cards.length
          ? skus.size + " SKU \u00b7 " + cards.length + " pesanan"
          : "Tidak ada pesanan"
      );
    }

    const button = bar.querySelector("#jks-bar-check");
    if (button) {
      button.disabled = state.bulkBusy || skus.size === 0;
      setText(button, state.bulkBusy ? "Mengecek\u2026" : "Cek Semua");
    }
  }

  /* ------------------------------------------------------------------ */
  /* Toast                                                              */
  /* ------------------------------------------------------------------ */

  function showToast(message, isError) {
    if (!toastEl || !toastEl.isConnected) {
      toastEl = h("div", "jks-toast", "");
      toastEl.id = TOAST_ID;
      toastEl.setAttribute("role", "status");
      document.body.appendChild(toastEl);
    }

    toastEl.classList.toggle("jks-toast--error", !!isError);
    setText(toastEl, message);
    toastEl.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 2400);
  }

  /* ------------------------------------------------------------------ */
  /* Popover                                                            */
  /* ------------------------------------------------------------------ */

  function ensurePopover() {
    if (popoverEl && popoverEl.isConnected) return popoverEl;

    popoverEl = h("div", "jks-popover");
    popoverEl.id = POPOVER_ID;
    popoverEl.hidden = true;

    popoverEl.addEventListener("mousedown", (event) => event.stopPropagation());
    popoverEl.addEventListener("click", (event) => event.stopPropagation());

    document.body.appendChild(popoverEl);

    if (popoverBound) return popoverEl;
    popoverBound = true;

    document.addEventListener(
      "mousedown",
      (event) => {
        if (!popoverEl || popoverEl.hidden) return;
        if (popoverEl.contains(event.target)) return;
        if (popoverContext && popoverContext.anchor.contains(event.target)) return;
        closePopover();
      },
      true
    );

    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") closePopover();
      },
      true
    );

    window.addEventListener(
      "scroll",
      (event) => {
        if (popoverEl && popoverEl.contains(event.target)) return;
        closePopover();
      },
      true
    );

    window.addEventListener("resize", closePopover);

    return popoverEl;
  }

  function closePopover() {
    if (popoverEl) popoverEl.hidden = true;
    popoverContext = null;
  }

  function positionPopover(anchor) {
    if (!popoverEl || !anchor) return;

    const rect = anchor.getBoundingClientRect();
    const width = popoverEl.offsetWidth || 330;
    const height = popoverEl.offsetHeight || 260;

    const left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, window.innerWidth - width - 8)
    );
    let top = rect.bottom + 6;

    if (top + height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - height - 6);
    }

    popoverEl.style.left = left + "px";
    popoverEl.style.top = top + "px";
  }

  function openPopover(anchor, context) {
    const pop = ensurePopover();
    popoverContext = Object.assign({ anchor: anchor }, context);
    pop.hidden = false;
    renderPopover();
    positionPopover(anchor);
  }

  function openPickPopover(anchor, key) {
    openPopover(anchor, { kind: "pick", key: key });
  }

  function openCardPopover(anchor, card) {
    openPopover(anchor, { kind: "card", card: card });
  }

  function refreshPopover() {
    if (!popoverEl || popoverEl.hidden || !popoverContext) return;

    if (!popoverContext.anchor || !popoverContext.anchor.isConnected) {
      closePopover();
      return;
    }

    renderPopover();
    positionPopover(popoverContext.anchor);
  }

  function renderPopover() {
    if (!popoverEl || !popoverContext) return;

    popoverEl.innerHTML = "";

    if (popoverContext.kind === "pick") {
      buildPickPopover(popoverContext);
    } else if (popoverContext.kind === "card") {
      buildCardPopover(popoverContext.card);
    }
  }

  function addPopoverHead(title, chipLabel, chipKey) {
    const head = h("div", "jks-pop-head");
    head.append(
      h("span", "jks-pop-title", title),
      h("span", "jks-chip jks-chip--" + chipKey, chipLabel)
    );
    popoverEl.appendChild(head);
  }

  function pickBranchCatalog(parts) {
    const list = S.JAKARTANOTEBOOK_BRANCHES.map(function (branch) {
      return { name: branch.name, category: branch.category };
    });

    const seen = new Set(
      list.map(function (branch) {
        return S.normalizeBranchName(branch.name);
      })
    );

    for (const part of parts) {
      const result = state.results.get(part);
      if (!result || result.error) continue;

      for (const branch of result.branches || []) {
        const key = S.normalizeBranchName(branch.name);
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({ name: branch.name, category: "other" });
      }
    }

    return list;
  }

  function buildPickRowButton(branch, parts, currentPick) {
    const availability = branchStateForParts(parts, branch.name);
    const selected =
      !!currentPick &&
      S.normalizeBranchName(currentPick) ===
        S.normalizeBranchName(branch.name);

    const row = h(
      "button",
      "jks-pick-row" + (selected ? " jks-pick-row--selected" : "")
    );
    row.type = "button";
    row.dataset.branch = branch.name;
    row.setAttribute("aria-pressed", selected ? "true" : "false");

    const dotKey =
      availability.key === "on"
        ? "on"
        : availability.key === "part"
          ? "part"
          : availability.key === "off"
            ? "off"
            : "none";

    row.append(
      h("span", "jks-pick-row-dot jks-pick-row-dot--" + dotKey, ""),
      h("span", "jks-pick-row-code", S.branchShort(branch.name)),
      h("span", "jks-pick-row-name", branch.name),
      h("span", "jks-pick-row-value", availability.label),
      h("span", "jks-pick-row-check", selected ? "\u2713" : "")
    );

    return row;
  }

  function buildPickPopover(context) {
    const key = context.key;
    const parts =
      key.indexOf("card:") === 0 ? [] : key.split("/").filter(Boolean);
    const pick = getPick(key);
    const view = parts.length
      ? getTargetView({ key: key, parts: parts })
      : null;

    addPopoverHead(
      parts.length ? key : "Penanda cabang",
      pick ? S.branchShort(pick.branch) : "Belum dipilih",
      pick ? "picked" : "idle"
    );

    const body = h("div", "jks-pop-body");

    if (!parts.length) {
      body.appendChild(
        h(
          "p",
          "jks-pop-note",
          "SKU tidak terdeteksi. Pilih cabang untuk menandai order manual pesanan ini."
        )
      );
    } else if (!view) {
      body.appendChild(
        h(
          "p",
          "jks-pop-note",
          "SKU belum dicek. Cabang tetap bisa dipilih manual."
        )
      );
    } else if (view.key === "error") {
      body.appendChild(
        h(
          "p",
          "jks-pop-note jks-pop-note--error",
          view.detail || "Data stok gagal diambil."
        )
      );
    } else if (view.status === "AVAILABLE" && !pick) {
      const infos = availableBranchInfos(view.entries || []);
      if (infos.length) {
        body.appendChild(
          h(
            "p",
            "jks-pop-note",
            infos.length +
              " cabang ready: " +
              infos.map(branchStockText).join(", ")
          )
        );
      }
    }

    const catalog = pickBranchCatalog(parts);
    const sections = [];

    for (const category of S.BRANCH_CATEGORIES) {
      const items = catalog.filter(function (branch) {
        return branch.category === category.key;
      });
      if (items.length) sections.push({ label: category.label, items: items });
    }

    const others = catalog.filter(function (branch) {
      return !S.BRANCH_CATEGORIES.some(function (category) {
        return category.key === branch.category;
      });
    });
    if (others.length) sections.push({ label: "Lainnya", items: others });

    for (const section of sections) {
      const group = h("div", "jks-pick-group");
      group.appendChild(h("p", "jks-pick-group-label", section.label));

      for (const branch of section.items) {
        const row = buildPickRowButton(branch, parts, pick ? pick.branch : "");

        row.addEventListener("click", function (event) {
          stopEvent(event);
          const name = row.dataset.branch;
          if (!name) return;
          setPick(key, name);
          closePopover();
        });

        group.appendChild(row);
      }

      body.appendChild(group);
    }

    popoverEl.appendChild(body);

    const foot = h("div", "jks-pop-foot");
    const times = parts
      .map(function (part) {
        const result = state.results.get(part);
        return result && !result.error ? result.checkedAt : 0;
      })
      .filter(Boolean);
    const newest = times.length ? Math.max.apply(null, times) : 0;

    foot.appendChild(
      h("span", "jks-pop-age", newest ? "Dicek " + S.formatAge(newest) : "")
    );

    const actions = h("div", "jks-pop-actions");

    if (pick) {
      const remove = h(
        "button",
        "jks-pop-action jks-pop-action--danger",
        "Hapus pilihan"
      );
      remove.type = "button";
      remove.addEventListener("click", function (event) {
        stopEvent(event);
        clearPick(key);
        closePopover();
      });
      actions.appendChild(remove);
    }

    if (parts.length) {
      const busy = parts.some(function (part) {
        return state.pending.has(part);
      });

      const again = h(
        "button",
        "jks-pop-action",
        busy ? "Memeriksa\u2026" : "Cek ulang"
      );
      again.type = "button";
      again.disabled = busy;
      again.addEventListener("click", function (event) {
        stopEvent(event);
        checkSkus(parts, true);
      });
      actions.appendChild(again);
    }

    foot.appendChild(actions);
    popoverEl.appendChild(foot);
  }


  function buildCardPopover(card) {
    const targets = collectSkuTargets(card);
    const views = targets.map(function (target) {
      return { target: target, view: getTargetView(target) };
    });
    const checkedCount = views.filter(function (item) {
      return item.view && item.view.key !== "pending";
    }).length;

    let chipKey = "idle";
    if (
      views.some(function (item) {
        return item.view && item.view.key === "out";
      })
    ) {
      chipKey = "out";
    } else if (
      views.some(function (item) {
        return item.view && item.view.key === "error";
      })
    ) {
      chipKey = "error";
    } else if (
      views.some(function (item) {
        return item.view && item.view.key === "pending";
      })
    ) {
      chipKey = "pending";
    } else if (targets.length && checkedCount === targets.length) {
      chipKey = "available";
    }

    addPopoverHead(
      "Ringkasan stok",
      checkedCount + "/" + targets.length + " SKU",
      chipKey
    );

    const body = h("div", "jks-pop-body");

    if (!targets.length) {
      body.appendChild(
        h("p", "jks-pop-note", "SKU tidak terdeteksi di card ini.")
      );
    } else {
      const list = h("div", "jks-branch-list");
      for (const item of views) {
        const pick = getPick(item.target.key);
        const row = h("div", "jks-branch");
        row.append(
          h("span", "jks-branch-name", item.target.key),
          h(
            "span",
            "jks-pick-mini" + (pick ? " jks-pick-mini--picked" : ""),
            pick ? S.branchShort(pick.branch) : "Belum dipilih"
          ),
          h(
            "span",
            "jks-chip jks-chip--" + (item.view ? item.view.key : "idle"),
            item.view ? item.view.label : "Belum dicek"
          )
        );
        list.appendChild(row);
      }
      body.appendChild(list);
    }

    popoverEl.appendChild(body);

    const foot = h("div", "jks-pop-foot");
    const times = views
      .map(function (item) {
        if (!item.view || !item.view.entries) return 0;
        return item.view.entries.reduce(function (max, entry) {
          return entry.result && !entry.result.error
            ? Math.max(max, entry.result.checkedAt || 0)
            : max;
        }, 0);
      })
      .filter(Boolean);
    const newest = times.length ? Math.max.apply(null, times) : 0;

    foot.appendChild(
      h("span", "jks-pop-age", newest ? "Dicek " + S.formatAge(newest) : "")
    );

    const allParts = [];
    for (const target of targets) {
      for (const part of target.parts) allParts.push(part);
    }
    const busy = allParts.some(function (part) {
      return state.pending.has(part);
    });

    const action = h(
      "button",
      "jks-pop-action",
      busy ? "Memeriksa\u2026" : "Cek ulang"
    );
    action.type = "button";
    action.disabled = busy || !allParts.length;
    action.addEventListener("click", (event) => {
      stopEvent(event);
      checkSkus(allParts, true);
    });
    foot.appendChild(action);

    popoverEl.appendChild(foot);
  }

  /* ------------------------------------------------------------------ */
  /* Aksi cek stok                                                      */
  /* ------------------------------------------------------------------ */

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

  async function checkSkus(skus, force) {
    const list = S.uniqueSkus(skus);
    if (!list.length) {
      showToast("SKU tidak ditemukan.", true);
      return;
    }

    for (const sku of list) state.pending.add(sku);
    scan();

    try {
      const response = await sendMessage({
        action: "fetchStock",
        skus: list,
        force: !!force,
      });

      if (!response || response.ok !== true) {
        throw new Error(
          (response && response.error) || "Gagal mengambil stok."
        );
      }

      for (const sku of list) {
        const raw = response.results && response.results[sku];
        if (raw) {
          state.results.set(sku, fromRaw(raw));
          continue;
        }

        const error = response.errors && response.errors[sku];
        if (error) state.results.set(sku, { error: String(error) });
      }

      const failed = list.filter(function (sku) {
        return response.errors && response.errors[sku];
      }).length;

      if (failed) {
        showToast(failed + " SKU gagal dicek. Klik badge untuk detail.", true);
      } else {
        showToast(list.length + " SKU dicek.");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal mengambil stok.";
      for (const sku of list) state.results.set(sku, { error: message });
      showToast(message, true);
    } finally {
      for (const sku of list) state.pending.delete(sku);
      scan();
    }
  }

  function collectCardParts(card) {
    const parts = [];
    for (const target of collectSkuTargets(card)) {
      for (const part of target.parts) parts.push(part);
    }
    return S.uniqueSkus(parts);
  }

  function onCardCheck(card) {
    const parts = collectCardParts(card);

    if (!parts.length) {
      showToast("SKU tidak terdeteksi di card ini.", true);
      logCardDebug(card);
      return;
    }

    if (
      parts.some(function (part) {
        return state.pending.has(part);
      })
    ) {
      return;
    }

    const force = parts.some(function (part) {
      return state.results.has(part);
    });

    checkSkus(parts, force);
  }

  async function checkAllCards() {
    if (state.bulkBusy) return;

    const parts = [];
    for (const card of document.querySelectorAll(CARD_SELECTOR)) {
      for (const part of collectCardParts(card)) parts.push(part);
    }

    const list = S.uniqueSkus(parts);
    if (!list.length) {
      showToast("Tidak ada SKU untuk dicek.", true);
      return;
    }

    state.bulkBusy = true;
    scan();

    try {
      await checkSkus(list, false);
    } finally {
      state.bulkBusy = false;
      scan();
    }
  }

  function logCardDebug(card) {
    try {
      const texts = [];
      for (const el of card.querySelectorAll("span, div, small, b, strong, td")) {
        if (el.children.length) continue;
        if (isOwnNode(el)) continue;
        const text = normalize(el.textContent);
        if (text && text.length <= 60) texts.push(text);
      }
      console.debug("[JKS] SKU tidak terdeteksi. Teks kandidat:", texts.slice(0, 40));
    } catch (_) {
      // abaikan
    }
  }

  /* ------------------------------------------------------------------ */
  /* Cache & konfigurasi                                                */
  /* ------------------------------------------------------------------ */

  async function hydrate() {
    const data = await chrome.storage.local.get([
      S.CACHE_KEY,
      S.CONFIG_KEY,
      S.PICKS_KEY,
    ]);

    state.config = S.normalizeConfig(data[S.CONFIG_KEY]);
    state.picks = normalizePickMap(data[S.PICKS_KEY]);

    const cache =
      data[S.CACHE_KEY] &&
      typeof data[S.CACHE_KEY] === "object" &&
      !Array.isArray(data[S.CACHE_KEY])
        ? data[S.CACHE_KEY]
        : {};

    const now = Date.now();
    const next = new Map();

    for (const key of Object.keys(cache)) {
      const entry = cache[key];
      if (!entry || typeof entry !== "object" || !entry.checkedAt) continue;
      if (now - entry.checkedAt > S.CACHE_MAX_AGE_MS) continue;

      const sku = S.normalizeSku(entry.sku || key);
      if (!sku) continue;

      const result = fromRaw(entry);
      if (result) next.set(sku, result);
    }

    for (const [sku, result] of state.results) {
      if (result && result.error && !next.has(sku)) next.set(sku, result);
    }

    state.results = next;
  }

  /**
   * Baca cache sekali saja; kalau gagal (mis. extension baru di-reload),
   * watchdog akan mencobanya lagi sampai batas percobaan.
   */
  function ensureHydrated() {
    if (hydrated || hydrateAttempts >= HYDRATE_MAX_ATTEMPTS) {
      return Promise.resolve();
    }

    if (!hydrating) {
      hydrateAttempts += 1;

      hydrating = hydrate()
        .then(function () {
          hydrated = true;
        })
        .catch(function () {
          // Biarkan watchdog / event berikutnya mencoba lagi.
        })
        .then(function () {
          hydrating = null;
        });
    }

    return hydrating;
  }

  function refreshFromStorage() {
    ensureHydrated().then(function () {
      requestScan();
    });
  }

  /**
   * Paksa baca ulang cache/config (mis. setelah pengaturan diubah atau
   * halaman dipulihkan dari bfcache).
   */
  function reloadFromStorage() {
    hydrated = false;
    hydrateAttempts = 0;
    refreshFromStorage();
  }

  /* ------------------------------------------------------------------ */
  /* Scan & observer                                                    */
  /* ------------------------------------------------------------------ */

  function scan() {
    if (!isTargetPage()) {
      teardown();
      return;
    }

    ensureObserver();

    livePicks.clear();

    const targetsByCard = new Map();

    for (const card of document.querySelectorAll(CARD_SELECTOR)) {
      try {
        const targets = collectSkuTargets(card);
        targetsByCard.set(card, targets);
        renderCard(card, targets);
        renderCardPicks(card, targets);
      } catch (_) {
        // Satu card bermasalah tidak boleh menghentikan card lain.
      }
    }

    cleanupPickOrphans();

    const bar = ensureBar();
    if (!bar.hidden) updateBar(targetsByCard);

    refreshPopover();
  }

  /**
   * Satu pintu untuk semua pemicu render ulang. Dipakai observer, event
   * navigasi SPA, dan watchdog.
   */
  function requestScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(runScheduledScan, SCAN_DEBOUNCE_MS);

    // Mutasi yang datang terus-menerus tidak boleh menunda render selamanya.
    if (!scanMaxTimer) {
      scanMaxTimer = setTimeout(runScheduledScan, SCAN_MAX_WAIT_MS);
    }
  }

  function runScheduledScan() {
    clearTimeout(scanTimer);
    clearTimeout(scanMaxTimer);
    scanTimer = null;
    scanMaxTimer = null;

    if (scanning) return;

    scanning = true;
    try {
      scan();
    } catch (_) {
      // Pemicu berikutnya akan mencoba lagi.
    } finally {
      scanning = false;
    }
  }

  /**
   * Observer dipasang ulang di setiap scan supaya tetap hidup walau halaman
   * mengganti <body> atau container daftar pesanan.
   */
  function ensureObserver() {
    const root = document.documentElement || document.body;
    if (!root) return;

    if (!observer) {
      observer = new MutationObserver(function (records) {
        if (mutationIsRelevant(records)) requestScan();
      });
    }

    observer.disconnect();
    observer.observe(root, { childList: true, subtree: true });
  }

  /**
   * Cek murah (tanpa parsing SKU) untuk mendeteksi UI kita yang hilang
   * akibat halaman merender ulang daftar pesanan.
   */
  function needsRescan() {
    const cards = document.querySelectorAll(CARD_SELECTOR);
    if (!cards.length) return false;

    for (const card of cards) {
      if (!getOwnHeader(card)) continue;
      if (!card.querySelector(".jks-card-controls")) return true;
    }

    const list = document.getElementById("affmo-order-list");
    const anchor = list || cards[0];
    if (anchor && anchor.parentElement && !document.getElementById(BAR_ID)) {
      return true;
    }

    for (const item of livePicks) {
      if (!item.isConnected) return true;
    }

    return false;
  }

  function startWatchdog() {
    if (watchdogTimer) return;

    watchdogTimer = setInterval(function () {
      if (!isTargetPage()) return;
      if (scanTimer || scanMaxTimer) return;

      if (!hydrated) {
        if (hydrateAttempts < HYDRATE_MAX_ATTEMPTS) refreshFromStorage();
        return;
      }

      if (needsRescan()) requestScan();
    }, WATCHDOG_MS);
  }

  function mutationIsRelevant(records) {
    for (const record of records) {
      if (record.type !== "childList") continue;

      const nodes = [];
      for (const node of record.addedNodes) nodes.push(node);
      for (const node of record.removedNodes) nodes.push(node);
      if (!nodes.length) continue;

      for (const node of nodes) {
        if (isOwnNode(node)) continue;
        if (node.nodeType !== 1) {
          if (!isOwnNode(node.parentNode)) return true;
          continue;
        }
        return true;
      }
    }

    return false;
  }

  function teardown() {
    clearTimeout(scanTimer);
    clearTimeout(scanMaxTimer);
    scanTimer = null;
    scanMaxTimer = null;

    for (const selector of [
      ".jks-card-controls",
      ".jks-pick-area",
      ".jks-hidden-skus",
      ".jks-card-manual",
      ".jks-pick",
      "#" + BAR_ID,
      "#" + POPOVER_ID,
      "#" + TOAST_ID,
    ]) {
      for (const el of document.querySelectorAll(selector)) el.remove();
    }

    popoverEl = null;
    popoverContext = null;
    livePicks.clear();
    state.pending.clear();
  }

  /**
   * Navigasi SPA tidak memicu popstate. Chrome modern menyediakan Navigation
   * API; pushState/replaceState dipasang sebagai cadangan.
   */
  function hookHistory() {
    if (
      window.navigation &&
      typeof window.navigation.addEventListener === "function"
    ) {
      try {
        window.navigation.addEventListener("navigate", onNavigation);
      } catch (_) {
        // abaikan
      }
    }

    for (const method of ["pushState", "replaceState"]) {
      const original = history[method];
      if (typeof original !== "function") continue;

      try {
        history[method] = function () {
          const result = original.apply(this, arguments);
          onNavigation();
          return result;
        };
      } catch (_) {
        // abaikan
      }
    }
  }

  function onNavigation() {
    requestScan();
  }

  function start() {
    try {
      scan();
    } catch (_) {
      // Biarkan halaman berjalan; observer dan watchdog akan mencoba lagi.
    }

    ensureObserver();
    startWatchdog();
    refreshFromStorage();

    try {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== "local") return;
        if (
          changes[S.CACHE_KEY] ||
          changes[S.CONFIG_KEY] ||
          changes[S.PICKS_KEY]
        ) {
          reloadFromStorage();
        }
      });
    } catch (_) {
      // Extension sudah di-reload; biarkan halaman apa adanya.
    }
  }

  window.addEventListener("popstate", onNavigation);
  window.addEventListener("hashchange", onNavigation);
  window.addEventListener("pageshow", function () {
    reloadFromStorage();
    requestScan();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") return;

    // Tab kembali aktif: cache mungkin berubah / sempat gagal dibaca.
    if (!hydrated) hydrateAttempts = 0;
    refreshFromStorage();
    requestScan();
  });

  hookHistory();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();

})();
