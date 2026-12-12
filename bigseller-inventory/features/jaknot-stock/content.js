/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
// ==========================================
// BIGSELLER -> JAKARTANOTEBOOK STOCK FILLER
// ==========================================
(function () {
  "use strict";

  const S = globalThis.BSJNStock;
  if (!S) return;

  const BUTTON_ID = "bsjn-fill-btn";
  const BADGE_CLASS = "bsjn-badge";
  const DEFAULT_LABEL = "Isi Stok JN";
  const BATCH_SIZE = 10;
  const BATCH_DELAY_MS = 200;
  const RESET_DELAY_MS = 3200;

  const resultBySku = new Map();
  const errorBySku = new Map();

  let currentConfig = S.normalizeConfig(null);
  let running = false;
  let resetTimer = null;

  // =======================
  // HALAMAN
  // =======================
  function getInoutType() {
    try {
      return (
        new URLSearchParams(window.location.search).get("inoutType") || ""
      ).toLowerCase();
    } catch (_) {
      return "";
    }
  }

  // Isi stok JN hanya dipakai di halaman stok masuk.
  function isStockInPage() {
    return (
      window.location.pathname.includes(
        "/web/inventory/inout/list/add/page.htm"
      ) && getInoutType() === "in"
    );
  }

  // =======================
  // HELPERS
  // =======================
  function delay(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function chunk(list, size) {
    const out = [];
    for (let index = 0; index < list.length; index += size) {
      out.push(list.slice(index, index + size));
    }
    return out;
  }

  function getRows() {
    const rows = document.querySelectorAll(".ant-table-tbody tr[data-row-key]");
    const out = [];

    for (const row of rows) {
      const skuEl = row.querySelector(
        '.sku_rows .sku_detail span[autoid^="sku_"]'
      );
      if (!skuEl) continue;

      const skus = S.parseSkuList(skuEl.textContent);
      if (!skus.length) continue;

      const input =
        row.querySelector('.qty_el input[autoid^="quantity_in_storage_"]') ||
        row.querySelector('input[autoid^="quantity_in_storage_"]');

      if (!input) continue;

      out.push({ row: row, skus: skus, input: input });
    }

    return out;
  }

  function rowItems(item) {
    return item.skus.map(function (sku) {
      return { sku: sku, raw: resultBySku.get(sku) || null };
    });
  }

  function rowHasError(item) {
    return item.skus.some(function (sku) {
      return errorBySku.has(sku);
    });
  }

  function rowIsComplete(item) {
    return item.skus.every(function (sku) {
      return resultBySku.has(sku) || errorBySku.has(sku);
    });
  }

  function rowErrorText(item) {
    for (const sku of item.skus) {
      if (errorBySku.has(sku)) return errorBySku.get(sku);
    }
    return "Gagal mengambil stok dari JakartaNotebook.";
  }

  function evaluateRow(item) {
    return S.evaluateSkus(rowItems(item), currentConfig);
  }

  function setInputValue(input, value) {
    const descriptor = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    );

    if (descriptor && descriptor.set) {
      descriptor.set.call(input, value);
    } else {
      input.value = value;
    }

    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function setButtonText(text) {
    const button = document.getElementById(BUTTON_ID);
    if (button) button.textContent = text;
  }

  function resetButtonLater() {
    clearTimeout(resetTimer);
    resetTimer = setTimeout(function () {
      if (!running) setButtonText(DEFAULT_LABEL);
    }, RESET_DELAY_MS);
  }

  function flashButton(text) {
    setButtonText(text);
    resetButtonLater();
  }

  function readConfig() {
    return new Promise(function (resolve) {
      try {
        chrome.storage.local.get(S.CONFIG_KEY, function (data) {
          if (chrome.runtime.lastError) {
            resolve(S.normalizeConfig(null));
            return;
          }
          resolve(S.normalizeConfig(data && data[S.CONFIG_KEY]));
        });
      } catch (_) {
        resolve(S.normalizeConfig(null));
      }
    });
  }

  function sendMessage(message) {
    return new Promise(function (resolve, reject) {
      try {
        chrome.runtime.sendMessage(message, function (response) {
          const lastError = chrome.runtime.lastError;
          if (lastError) {
            reject(new Error(lastError.message));
            return;
          }
          resolve(response);
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  // =======================
  // BADGE
  // =======================
  function badgeTitle(evaluation) {
    const parts = Array.isArray(evaluation.parts) ? evaluation.parts : [];
    if (parts.length < 2) return evaluation.branchName || "";

    return parts
      .map(function (part) {
        let detail = part.label || "";

        if (part.status === "AVAILABLE") {
          detail =
            (part.branchShort ? part.branchShort + " " : "") +
            "Tersedia \u2192 " +
            part.qty;
        } else if (part.status === "LIMITED") {
          detail =
            (part.branchShort ? part.branchShort + " " : "") +
            "Sisa " +
            part.qty;
        }

        return part.sku + ": " + detail;
      })
      .join("\n");
  }

  function badgeMeta(evaluation) {
    let meta = null;

    switch (evaluation.status) {
      case "AVAILABLE":
        meta = {
          text:
            evaluation.branchShort + " \u00b7 Tersedia \u2192 " + evaluation.qty,
          tone: "ok",
        };
        break;
      case "LIMITED":
        meta = {
          text: evaluation.branchShort + " \u00b7 Sisa " + evaluation.qty,
          tone: "limited",
        };
        break;
      case "OUT_OF_STOCK":
        meta = { text: "Habis", tone: "muted" };
        break;
      case "NOT_FOUND":
        meta = { text: "Tidak ditemukan", tone: "muted" };
        break;
      case "INACTIVE":
        meta = { text: "Nonaktif", tone: "muted" };
        break;
      default:
        return null;
    }

    // SKU gabungan: tunjukkan berapa SKU yang ready dari total.
    if (evaluation.total > 1 && evaluation.readyCount > 0) {
      meta.text +=
        " \u00b7 " +
        evaluation.readyCount +
        "/" +
        evaluation.total +
        " ready";
    }

    meta.title = badgeTitle(evaluation);
    return meta;
  }

  function renderBadges() {
    if (!isStockInPage()) return;

    for (const item of getRows()) {
      const detail = item.row.querySelector(".sku_detail");
      if (!detail) continue;

      // Jangan ubah badge selama data baris ini belum lengkap.
      if (!rowIsComplete(item)) continue;

      let meta = null;

      if (rowHasError(item)) {
        meta = {
          text: "Gagal cek",
          tone: "error",
          title: rowErrorText(item),
        };
      } else {
        meta = badgeMeta(evaluateRow(item));
      }

      const existing = detail.querySelector("." + BADGE_CLASS);

      if (!meta) {
        if (existing) existing.remove();
        continue;
      }

      if (
        existing &&
        existing.dataset.bsjnText === meta.text &&
        existing.dataset.bsjnTone === meta.tone &&
        existing.dataset.bsjnTitle === (meta.title || "")
      ) {
        continue;
      }

      if (existing) existing.remove();

      const badge = document.createElement("span");
      badge.className = BADGE_CLASS + " bsjn-badge--" + meta.tone;
      badge.textContent = meta.text;
      badge.dataset.bsjnText = meta.text;
      badge.dataset.bsjnTone = meta.tone;
      badge.dataset.bsjnTitle = meta.title || "";
      if (meta.title) badge.title = meta.title;

      detail.appendChild(badge);
    }
  }

  // =======================
  // FILL
  // =======================
  function applyResults(rows) {
    for (const item of rows) {
      if (!rowIsComplete(item)) continue;

      // Baris yang gagal dicek tidak diapa-apakan supaya isian lama aman.
      if (rowHasError(item)) continue;

      const evaluation = evaluateRow(item);
      const value = evaluation.qty == null ? "" : String(evaluation.qty);

      if (item.input.value === value) continue;
      setInputValue(item.input, value);
    }
  }

  function summarize(rows) {
    let filled = 0;
    let empty = 0;
    let failed = 0;

    for (const item of rows) {
      if (!rowIsComplete(item)) continue;

      if (rowHasError(item)) {
        failed++;
        continue;
      }

      const evaluation = evaluateRow(item);
      if (evaluation.qty == null) empty++;
      else filled++;
    }

    const parts = [filled + " terisi"];
    if (empty) parts.push(empty + " kosong");
    if (failed) parts.push(failed + " gagal");

    return { filled: filled, empty: empty, failed: failed, text: parts.join(" \u00b7 ") };
  }

  async function runFill() {
    if (running || !isStockInPage()) return;

    const rows = getRows();
    if (!rows.length) {
      flashButton("Tidak ada SKU");
      return;
    }

    const button = document.getElementById(BUTTON_ID);
    const uniqueSkus = S.uniqueSkus(
      rows.reduce(function (all, item) {
        return all.concat(item.skus);
      }, [])
    );

    running = true;
    clearTimeout(resetTimer);
    resultBySku.clear();
    errorBySku.clear();
    if (button) button.disabled = true;

    currentConfig = await readConfig();

    const batches = chunk(uniqueSkus, BATCH_SIZE);
    let processed = 0;

    for (let index = 0; index < batches.length; index++) {
      if (index > 0) await delay(BATCH_DELAY_MS);

      const batch = batches[index];

      try {
        const response = await sendMessage({
          action: "bsjnFetchStock",
          skus: batch,
        });

        if (!response || response.ok !== true) {
          throw new Error(
            response && response.error
              ? response.error
              : "Gagal mengambil stok dari JakartaNotebook."
          );
        }

        for (const sku of batch) {
          if (response.results && response.results[sku]) {
            resultBySku.set(sku, response.results[sku]);
          }
          if (response.errors && response.errors[sku]) {
            errorBySku.set(sku, response.errors[sku]);
          }
        }
      } catch (error) {
        const messageText =
          error instanceof Error
            ? error.message
            : "Gagal mengambil stok dari JakartaNotebook.";

        for (const sku of batch) errorBySku.set(sku, messageText);
      }

      processed += batch.length;
      setButtonText("Cek " + processed + "/" + uniqueSkus.length);
      applyResults(rows);
    }

    renderBadges();

    const summary = summarize(rows);
    running = false;
    if (button) button.disabled = false;

    setButtonText(summary.text);
    resetButtonLater();
  }

  // =======================
  // BUTTON
  // =======================
  function ensureButton() {
    const existing = document.getElementById(BUTTON_ID);

    if (!isStockInPage()) {
      if (existing) existing.remove();
      return;
    }

    if (existing) return;

    const headerQty =
      document.querySelector(".ant-table-thead .qty_el") ||
      document.querySelector(".qty_el");
    if (!headerQty) return;

    const button = document.createElement("button");
    button.id = BUTTON_ID;
    button.type = "button";
    button.className = "bsjn-btn";
    button.textContent = DEFAULT_LABEL;
    button.title =
      "Isi jumlah stok dari stok cabang JakartaNotebook yang dipantau (isi lama ditimpa).";
    button.addEventListener("click", runFill);

    const copyButton = headerQty.querySelector("#copy-stock-btn");
    if (copyButton && copyButton.parentNode === headerQty) {
      copyButton.insertAdjacentElement("afterend", button);
    } else {
      headerQty.appendChild(button);
    }
  }

  // =======================
  // OBSERVER (SPA / RE-RENDER)
  // =======================
  let renderTimer = null;

  const observer = new MutationObserver(function () {
    ensureButton();

    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderBadges, 150);
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== "local" || !changes[S.CONFIG_KEY]) return;
      currentConfig = S.normalizeConfig(changes[S.CONFIG_KEY].newValue);
      renderBadges();
    });
  }

  // =======================
  // INIT
  // =======================
  ensureButton();
  renderBadges();

  const interval = setInterval(function () {
    ensureButton();
    if (document.getElementById(BUTTON_ID)) clearInterval(interval);
  }, 1000);
})();

})();
