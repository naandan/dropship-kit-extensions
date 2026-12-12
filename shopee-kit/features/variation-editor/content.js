/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
function cleanText(value) {
  return (value || "")
    .replace(/\s+/g, " ")
    .replace(/<!---->/g, "")
    .trim();
}

function getText(el) {
  if (!el) return "";

  const clone = el.cloneNode(true);

  clone
    .querySelectorAll(
      [
        "img",
        "svg",
        "button",
        "input",
        "textarea",
        ".image-manager-wrapper",
        ".shopee-image-manager",
        ".eds-popover",
        ".eds-popper",
        ".eds-modal",
        ".resize-triggers"
      ].join(",")
    )
    .forEach((node) => node.remove());

  return cleanText(clone.innerText || clone.textContent || "");
}

function getRootContainer() {
  return (
    document.querySelector(".variation-model-table-container") ||
    document.querySelector(".variation-model-table")
  );
}

function getFixedLeft() {
  const root = getRootContainer();
  return root?.querySelector(".variation-model-table-fixed-left") || null;
}

function getMiddleScroll() {
  const root = getRootContainer();
  return root?.querySelector(".variation-model-table-middle-scroll") || null;
}

function getVariationHeaders() {
  const fixedLeft = getFixedLeft();
  const header = fixedLeft?.querySelector(".variation-model-table-header");
  if (!header) return [];

  return [...header.querySelectorAll(".table-cell.table-header")]
    .map((cell, index) => ({
      index,
      name: getText(cell) || `Variasi ${index + 1}`,
      rect: cell.getBoundingClientRect()
    }))
    .filter((item) => item.name);
}

function getAttributeHeaders() {
  const middle = getMiddleScroll();
  const header = middle?.querySelector(".variation-model-table-header");
  if (!header) return [];

  return [...header.querySelectorAll(".table-cell.table-header")].map((cell, index) => ({
    index,
    name: getText(cell),
    className: cell.className || "",
    rect: cell.getBoundingClientRect()
  }));
}

function getMiddleRows() {
  const middle = getMiddleScroll();
  if (!middle) return [];

  return [
    ...middle.querySelectorAll(
      ".variation-model-table-body .table-cell-wrapper"
    )
  ].filter((row) => row.querySelector("input, textarea"));
}

function getFixedBodyCells() {
  const fixedLeft = getFixedLeft();
  const body = fixedLeft?.querySelector(".variation-model-table-body");
  if (!body) return [];

  return [...body.querySelectorAll(".table-cell")]
    .filter((cell) => {
      if (cell.classList.contains("table-header")) return false;
      const text = getText(cell);
      const rect = cell.getBoundingClientRect();
      return text && rect.width > 0 && rect.height > 0;
    })
    .map((cell) => ({
      el: cell,
      text: getText(cell),
      rect: cell.getBoundingClientRect()
    }));
}

function isYInside(rect, y) {
  return y >= rect.top - 2 && y <= rect.bottom + 2;
}

function horizontalOverlap(a, b) {
  const left = Math.max(a.left, b.left);
  const right = Math.min(a.right, b.right);
  return Math.max(0, right - left);
}

function getVariationValueForRow(rowRect, headerRect, cells) {
  const y = rowRect.top + rowRect.height / 2;

  const candidates = cells
    .map((cell) => {
      const overlap = horizontalOverlap(headerRect, cell.rect);
      const yInside = isYInside(cell.rect, y);

      return {
        ...cell,
        overlap,
        yInside,
        score: (yInside ? 10000 : 0) + overlap - Math.abs((cell.rect.top + cell.rect.height / 2) - y)
      };
    })
    .filter((cell) => cell.overlap > 8 && cell.yInside)
    .sort((a, b) => b.score - a.score);

  return candidates[0]?.text || "";
}

function getDirectCells(row) {
  const direct = [...row.children].filter((child) =>
    child.classList?.contains("table-cell")
  );

  if (direct.length) return direct;

  return [...row.querySelectorAll(":scope > .table-cell")];
}

function findInputByColumn(row, keywords) {
  const cells = getDirectCells(row);

  for (const cell of cells) {
    const text = getText(cell).toLowerCase();
    const className = (cell.className || "").toLowerCase();

    const matched = keywords.some((keyword) => {
      const key = keyword.toLowerCase();
      return text.includes(key) || className.includes(key);
    });

    if (matched) {
      const input = cell.querySelector("input, textarea");
      if (input) return input;
    }
  }

  return null;
}

function findPriceInput(row) {
  return (
    row.querySelector(".price-column input") ||
    findInputByColumn(row, ["price", "harga"]) ||
    findInputByPosition(row, 0)
  );
}

function findStockInput(row) {
  return (
    row.querySelector(".stock-column input") ||
    findInputByColumn(row, ["stock", "stok"]) ||
    findInputByPosition(row, 1)
  );
}

function findSkuInput(row) {
  return (
    row.querySelector(".sku-column textarea, .sku-column input") ||
    findInputByColumn(row, ["sku", "kode variasi", "kode"]) ||
    findInputByPosition(row, 2)
  );
}

function findInputByPosition(row, inputIndex) {
  const inputs = [...row.querySelectorAll("input, textarea")].filter((input) => {
    const rect = input.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && !input.disabled;
  });

  return inputs[inputIndex] || null;
}

function setNativeValue(element, value) {
  if (!element) return false;

  element.focus();

  const prototype = Object.getPrototypeOf(element);
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");

  if (descriptor?.set) {
    descriptor.set.call(element, value);
  } else {
    element.value = value;
  }

  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
  element.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
  element.dispatchEvent(new Event("blur", { bubbles: true }));

  return true;
}

function buildItem(row, rowIndex, variationHeaders, fixedCells) {
  const rowRect = row.getBoundingClientRect();
  const variations = {};

  variationHeaders.forEach((header) => {
    variations[header.name] = getVariationValueForRow(rowRect, header.rect, fixedCells);
  });

  return {
    rowIndex,
    variations,
    values: {
      price: findPriceInput(row)?.value || "",
      stock: findStockInput(row)?.value || "",
      sku: findSkuInput(row)?.value || ""
    }
  };
}

function parseVariationTable() {
  const root = getRootContainer();

  if (!root) {
    return {
      variationHeaders: [],
      attributeHeaders: [],
      variationOptions: {},
      items: []
    };
  }

  const variationHeaderInfo = getVariationHeaders();
  const attributeHeaders = getAttributeHeaders();
  const fixedCells = getFixedBodyCells();
  const middleRows = getMiddleRows();

  const items = middleRows.map((row, index) =>
    buildItem(row, index, variationHeaderInfo, fixedCells)
  );

  const variationHeaders = variationHeaderInfo.map((item) => item.name);
  const variationOptions = {};

  variationHeaders.forEach((header) => {
    variationOptions[header] = [
      ...new Set(items.map((item) => item.variations[header]).filter(Boolean))
    ];
  });

  return {
    variationHeaders,
    attributeHeaders,
    variationOptions,
    items
  };
}

function getLiveItem(rowIndex) {
  const rows = getMiddleRows();
  const row = rows[rowIndex];

  if (!row) return null;

  return {
    rowIndex,
    priceInput: findPriceInput(row),
    stockInput: findStockInput(row),
    skuInput: findSkuInput(row)
  };
}

function isMatch(item, match) {
  const entries = Object.entries(match || {}).filter(([, values]) => values.length);

  if (!entries.length) return true;

  return entries.every(([variationName, allowedValues]) => {
    return allowedValues.includes(item.variations[variationName]);
  });
}

function buildPreviewText(items, maxRows = 18) {
  if (!items.length) return "Tidak ada baris yang cocok.";

  const lines = items.slice(0, maxRows).map((item) => {
    const vars = Object.entries(item.variations)
      .map(([key, value]) => `${key}: ${value}`)
      .join(" | ");

    const price = item.values?.price ? ` | Harga: ${item.values.price}` : "";
    const stock = item.values?.stock ? ` | Stok: ${item.values.stock}` : "";

    return `#${item.rowIndex + 1} ${vars}${price}${stock}`;
  });

  if (items.length > maxRows) {
    lines.push(`...dan ${items.length - maxRows} baris lainnya`);
  }

  return lines.join("\n");
}

function previewUpdate(rule) {
  const parsed = parseVariationTable();
  const targets = parsed.items.filter((item) => isMatch(item, rule.match));

  return {
    count: targets.length,
    previewText: buildPreviewText(targets)
  };
}

function applyUpdate(rule) {
  const parsed = parseVariationTable();
  const targets = parsed.items.filter((item) => isMatch(item, rule.match));

  let updatedCount = 0;

  targets.forEach((target) => {
    const liveItem = getLiveItem(target.rowIndex);
    if (!liveItem) return;

    let touched = false;

    if (rule.update?.price) {
      touched = setNativeValue(liveItem.priceInput, rule.update.price) || touched;
    }

    if (rule.update?.stock) {
      touched = setNativeValue(liveItem.stockInput, rule.update.stock) || touched;
    }

    if (rule.update?.sku) {
      touched = setNativeValue(liveItem.skuInput, rule.update.sku) || touched;
    }

    if (touched) updatedCount++;
  });

  return {
    updatedCount,
    previewText: buildPreviewText(targets)
  };
}

if (!window.__DK_VARIATION_EDITOR__) {
  window.__DK_VARIATION_EDITOR__ = true;

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    try {
      if (message.action === "SCAN_VARIATIONS") {
        sendResponse(parseVariationTable());
        return true;
      }

      if (message.action === "PREVIEW_UPDATE") {
        sendResponse(previewUpdate(message.payload));
        return true;
      }

      if (message.action === "APPLY_UPDATE") {
        sendResponse(applyUpdate(message.payload));
        return true;
      }

      sendResponse({ error: true, message: "Action tidak dikenal." });
      return true;
    } catch (error) {
      sendResponse({
        error: true,
        message: error.message || "Terjadi error di content script."
      });
      return true;
    }
  });
}

})();
