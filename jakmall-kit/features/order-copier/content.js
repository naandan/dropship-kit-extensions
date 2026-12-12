/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
(() => {
  "use strict";

  const TARGET_ORIGIN = "https://www.jakmall.com";
  const TARGET_PATH = "/mitra/purchase-history";

  const TOOLBAR_ID = "jm-order-copy-bar";
  const CHECKBOX_CLASS = "jm-order-checkbox";
  const PICK_CLASS = "jm-pick";
  const CARD_PICK_CLASS = "jm-pick--card";

  // Nomor yang sedang dipilih, disimpan agar pilihan tidak hilang saat
  // daftar pesanan di-render ulang oleh Vue (mis. lazy load / ganti tab).
  const selected = new Set();

  let barEl = null;
  let toastEl = null;
  let toastTimer = null;
  let observer = null;
  let scanTimer = null;

  function normalize(text) {
    return (text || "").replace(/\s+/g, " ").trim();
  }

  function isTargetPage() {
    const path = location.pathname.replace(/\/+$/, "");
    return location.origin === TARGET_ORIGIN && path === TARGET_PATH;
  }

  function getOwnHeader(card) {
    const inner = card.firstElementChild;
    if (!inner || !inner.classList.contains("affmo__card-inner")) return null;

    for (const child of inner.children) {
      if (child.classList.contains("affmo__card-header")) return child;
    }

    return null;
  }

  /**
   * Ambil nomor pesanan marketplace dari teks channel, contoh:
   *   INDOGENZ - 261120S163G3WW
   *   indogenz tiktok - 587286871601153074
   * Nomor diambil dari tanda "-" terakhir agar nama channel yang mengandung
   * tanda hubung tidak ikut terbaca.
   */
  function extractInvoice(text) {
    const pattern = /(?:^|\s)[-\u2013\u2014]\s*([A-Za-z0-9][A-Za-z0-9_-]{5,})/g;
    let match;
    let last = null;

    while ((match = pattern.exec(text)) !== null) {
      last = match[1];
    }

    return last;
  }

  /**
   * Nomor invoice panjang ditampilkan terpotong di trigger popover
   * (mis. "5872...1153074"), tetapi versi lengkap ada di dalam
   * .popover__content saat tooltip ditampilkan.
   */
  function getInvoiceFromChannel(channel) {
    const row = channel.querySelector(".flex--simple");
    if (!row) return { value: null, truncated: false };

    const popover = row.querySelector(".popover.flex--no-shrink");
    if (!popover) return { value: null, truncated: false };

    for (const child of popover.children) {
      if (!child.classList.contains("popover__content")) continue;

      const value = normalize(child.textContent);
      if (/^[A-Za-z0-9][A-Za-z0-9_-]{5,}$/.test(value)) {
        return { value, truncated: false };
      }
    }

    const trigger = popover.querySelector(".popover__trigger") || popover;
    const visible = normalize(trigger.textContent);

    if (/^[A-Za-z0-9][A-Za-z0-9_-]{5,}$/.test(visible)) {
      return { value: visible, truncated: false };
    }

    // Nomor terlalu panjang dan dipotong menjadi "ABCD...12345678901".
    if (/^[A-Za-z0-9]{1,8}\.\.\.[A-Za-z0-9]{4,}$/.test(visible)) {
      return { value: null, truncated: true };
    }

    return { value: null, truncated: false };
  }

  function getInvoiceFromLeaves(header) {
    let last = null;

    for (const el of header.querySelectorAll("span, div")) {
      if (el.children.length > 0) continue;

      const match = normalize(el.textContent).match(
        /^[-\u2013\u2014]\s*([A-Za-z0-9][A-Za-z0-9_-]{5,})$/
      );
      if (match) last = match[1];
    }

    return last;
  }

  function getOrderNumber(card) {
    const header = getOwnHeader(card);
    if (!header) return null;

    // Desktop: channel punya elemen sendiri.
    const channel = header.querySelector(".affmo__header-content-channel");
    if (channel) {
      const invoice = getInvoiceFromChannel(channel);
      if (invoice.value) return invoice.value;

      // Jangan menyalin nomor yang terpotong.
      if (invoice.truncated) return null;

      const channelText = normalize(channel.textContent);
      if (/[A-Za-z0-9]{1,8}\.\.\.[A-Za-z0-9]{4,}/.test(channelText)) return null;

      const fromChannel = extractInvoice(channelText);
      if (fromChannel) return fromChannel;
    }

    // Tablet: invoice ada pada span "- NOMOR".
    const fromLeaves = getInvoiceFromLeaves(header);
    if (fromLeaves) return fromLeaves;

    // Variasi markup lain.
    return extractInvoice(normalize(header.textContent));
  }

  function getCardItems() {
    const items = [];

    for (const card of document.querySelectorAll(".affmo__card-wrapper")) {
      const orderNumber = getOrderNumber(card);
      if (orderNumber) items.push({ card, orderNumber });
    }

    return items;
  }

  function getCheckboxes() {
    // Hanya checkbox milik versi ini, bukan milik ekstensi versi lama.
    return [
      ...document.querySelectorAll(
        `.${CARD_PICK_CLASS} .${CHECKBOX_CLASS}`
      ),
    ];
  }

  /**
   * Jika halaman masih menjalankan versi lama (toolbar fixed di bawah),
   * sembunyikan tanpa menghapus agar observer versi lama tidak membuatnya
   * ulang terus-menerus.
   */
  function neutralizeLegacyUI() {
    const legacyBar = document.getElementById("jm-order-copy-toolbar");
    if (legacyBar) {
      legacyBar.style.setProperty("display", "none", "important");
      legacyBar.setAttribute("aria-hidden", "true");
    }

    for (const el of document.querySelectorAll(".jm-order-checkbox-wrap")) {
      el.style.setProperty("display", "none", "important");
      el.setAttribute("aria-hidden", "true");
    }
  }

  function updateUI() {
    const boxes = getCheckboxes();
    const total = boxes.length;
    const checked = boxes.filter((box) => box.checked).length;

    const count = document.getElementById("jm-copy-bar-count");
    if (count) {
      const label = total
        ? `${checked} dari ${total} dipilih`
        : "Tidak ada pesanan";

      // Jangan menulis ulang teks yang sama: pergantian textContent selalu
      // menghasilkan mutasi DOM, yang memicu observer ini lagi (loop).
      if (count.textContent !== label) count.textContent = label;

      count.classList.toggle("jm-has-selection", checked > 0);
    }

    const copyBtn = document.getElementById("jm-copy-bar-copy");
    if (copyBtn) copyBtn.disabled = checked === 0;

    const clearBtn = document.getElementById("jm-copy-bar-clear");
    if (clearBtn) clearBtn.hidden = checked === 0;

    const selectAll = document.getElementById("jm-copy-bar-select-all");
    if (selectAll) {
      selectAll.checked = total > 0 && checked === total;
      selectAll.indeterminate = checked > 0 && checked < total;
    }
  }

  function buildCheckbox(orderNumber) {
    const label = document.createElement("label");
    label.className = `${PICK_CLASS} ${CARD_PICK_CLASS}`;
    label.title = `Pilih pesanan ${orderNumber}`;

    const input = document.createElement("input");
    input.type = "checkbox";
    input.className = CHECKBOX_CLASS;
    input.dataset.orderNumber = orderNumber;
    input.setAttribute("aria-label", `Pilih pesanan ${orderNumber}`);
    input.checked = selected.has(orderNumber);

    const box = document.createElement("span");
    box.className = "jm-box";
    box.setAttribute("aria-hidden", "true");

    // Jangan sampai klik checkbox membuka detail pesanan (khususnya di tablet).
    label.addEventListener("click", (event) => event.stopPropagation());
    input.addEventListener("click", (event) => event.stopPropagation());

    input.addEventListener("change", () => {
      const value = input.dataset.orderNumber;
      if (!value) return;

      if (input.checked) selected.add(value);
      else selected.delete(value);

      updateUI();
    });

    label.append(input, box);
    return label;
  }

  function createCheckbox(card, orderNumber) {
    const header = getOwnHeader(card);
    if (!header) return;

    const existing = header.querySelector(
      `.${CARD_PICK_CLASS} .${CHECKBOX_CLASS}`
    );
    if (existing) {
      const previous = existing.dataset.orderNumber;

      // Elemen kartu dipakai ulang oleh Vue untuk pesanan lain.
      if (previous && previous !== orderNumber) {
        existing.dataset.orderNumber = orderNumber;
        existing.setAttribute("aria-label", `Pilih pesanan ${orderNumber}`);
        existing.checked = selected.has(orderNumber);

        const label = existing.closest(`.${PICK_CLASS}`);
        if (label) label.title = `Pilih pesanan ${orderNumber}`;
      }

      return;
    }

    const checkbox = buildCheckbox(orderNumber);
    const headerTop = header.querySelector(".affmo__header-top");

    if (headerTop) {
      headerTop.insertBefore(checkbox, headerTop.firstElementChild);
      return;
    }

    // Tampilan tablet: sisipkan di baris kode pesanan agar tetap satu baris.
    const code = header.querySelector(".affmo__card-code");
    const row = code ? code.parentElement : null;

    if (row && row !== header && header.contains(row)) {
      row.insertBefore(checkbox, row.firstChild);
      return;
    }

    header.insertBefore(checkbox, header.firstChild);
  }

  function buildToolbar() {
    const bar = document.createElement("div");
    bar.id = TOOLBAR_ID;
    bar.hidden = true;
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Salin nomor pesanan marketplace");

    bar.innerHTML = `
      <div class="jm-bar-left">
        <label class="jm-pick jm-copy-bar-select-all">
          <input type="checkbox" id="jm-copy-bar-select-all" aria-label="Pilih semua pesanan">
          <span class="jm-box" aria-hidden="true"></span>
          <span>Pilih Semua</span>
        </label>
        <span class="jm-bar-sep" aria-hidden="true"></span>
        <span id="jm-copy-bar-count">0 dipilih</span>
      </div>

      <div class="jm-bar-right">
        <button type="button" id="jm-copy-bar-clear" hidden>Bersihkan</button>
        <button type="button" id="jm-copy-bar-copy" disabled>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <rect x="9" y="9" width="11" height="11" rx="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
          <span>Salin No. Pesanan</span>
        </button>
      </div>
    `;

    const selectAll = bar.querySelector("#jm-copy-bar-select-all");
    selectAll.addEventListener("change", () => {
      const next = selectAll.checked;

      for (const box of getCheckboxes()) {
        box.checked = next;
        const value = box.dataset.orderNumber;
        if (!value) continue;

        if (next) selected.add(value);
        else selected.delete(value);
      }

      updateUI();
    });

    bar.querySelector("#jm-copy-bar-clear").addEventListener("click", () => {
      selected.clear();
      for (const box of getCheckboxes()) box.checked = false;
      updateUI();
    });

    bar.querySelector("#jm-copy-bar-copy").addEventListener("click", copySelected);

    return bar;
  }

  function ensureToolbar(hasCards) {
    if (!barEl) barEl = buildToolbar();

    const anchor = document.getElementById("affmo-order-list");
    if (!anchor || !anchor.parentElement) {
      barEl.hidden = true;
      return;
    }

    // Vue dapat me-render ulang area ini, jadi pastikan bar selalu kembali
    // di atas daftar pesanan. Cukup di parent yang sama dan sebelum daftar:
    // syarat "tepat bersebelahan" membuat bar ini dan bar ekstensi lain
    // (mis. Jakmall Stock Checker) saling mendorong terus-menerus.
    const beforeAnchor =
      barEl.parentElement === anchor.parentElement &&
      (barEl.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING) !==
        0;

    if (!beforeAnchor) {
      anchor.parentElement.insertBefore(barEl, anchor);
    }

    barEl.hidden = !hasCards;
  }

  async function writeClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {
      // Lanjut ke fallback di bawah.
    }

    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0;";
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, area.value.length);
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  async function copySelected() {
    const numbers = [];

    for (const box of getCheckboxes()) {
      if (!box.checked) continue;
      const value = box.dataset.orderNumber;
      if (value && !numbers.includes(value)) numbers.push(value);
    }

    if (!numbers.length) return;

    const ok = await writeClipboard(numbers.join("\n"));

    if (ok) {
      showToast(`${numbers.length} nomor pesanan disalin`);
    } else {
      showToast("Gagal menyalin. Coba lagi.", true);
    }
  }

  function showToast(message, isError = false) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "jm-copy-bar-toast";
      toastEl.setAttribute("role", "status");
      toastEl.innerHTML = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m5 12 4 4L19 6"></path>
        </svg>
        <span></span>
      `;
      document.body.appendChild(toastEl);
    }

    toastEl.classList.toggle("jm-toast--error", isError);
    toastEl.querySelector("span").textContent = message;
    toastEl.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 2200);
  }

  function teardown() {
    if (scanTimer) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }

    if (barEl) {
      barEl.remove();
      barEl = null;
    }

    for (const el of document.querySelectorAll(`.${PICK_CLASS}`)) el.remove();

    if (toastEl) {
      toastEl.remove();
      toastEl = null;
    }

    selected.clear();
  }

  function scan() {
    if (!isTargetPage()) {
      teardown();
      return;
    }

    neutralizeLegacyUI();

    const items = getCardItems();
    for (const item of items) createCheckbox(item.card, item.orderNumber);

    ensureToolbar(items.length > 0);
    updateUI();
  }

  function scheduleScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 200);
  }

  /**
   * Abaikan mutasi yang berasal dari toolbar kita sendiri supaya observer
   * tidak memicu dirinya sendiri.
   */
  function isOwnMutation(records) {
    for (const record of records) {
      const target = record.target;
      const el =
        target && target.nodeType === 1
          ? target
          : target
            ? target.parentElement
            : null;

      if (!el) return false;
      if (el.id === TOOLBAR_ID) continue;
      if (el.closest && el.closest(`#${TOOLBAR_ID}`)) continue;

      return false;
    }

    return true;
  }

  function start() {
    scan();

    if (!observer) {
      observer = new MutationObserver((records) => {
        if (isOwnMutation(records)) return;
        scheduleScan();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  window.addEventListener("popstate", scheduleScan);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();

})();
