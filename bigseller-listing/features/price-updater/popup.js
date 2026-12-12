var $ = function (id) { return document.getElementById(id); };

var state = {
  skus: [],
  results: [],
};

function show(el) { el.classList.remove("hidden"); }
function hide(el) { el.classList.add("hidden"); }
function setStatus(el, msg) { el.textContent = msg; }

function formatPrice(num) {
  if (!num || num === 0) return "-";
  return "Rp" + num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function parsePriceValue(val) {
  if (!val) return 0;
  var cleaned = String(val).replace(/[^0-9]/g, '');
  return parseInt(cleaned, 10) || 0;
}

var DEFAULT_RULES = [
  { minPrice: 0, maxPrice: 9999, operation: "MULTIPLY", value: 3 },
  { minPrice: 10000, maxPrice: 500000, operation: "MULTIPLY", value: 2 },
  { minPrice: 500001, maxPrice: null, operation: "ADD", value: 500000 },
];

/* ─── Price Calculation (mirror of background.js) ─── */

function normalizePriceRules(value) {
  if (!Array.isArray(value)) return DEFAULT_RULES;
  var rules = value.map(function (rule) {
    if (!rule || typeof rule !== "object") return null;
    var minPrice = Number(rule.minPrice);
    var maxPrice = rule.maxPrice === null || rule.maxPrice === "" ? null : Number(rule.maxPrice);
    var operation = rule.operation;
    var ruleValue = Number(rule.value);
    if (!Number.isFinite(minPrice) || minPrice < 0) return null;
    if (maxPrice !== null && (!Number.isFinite(maxPrice) || maxPrice < minPrice)) return null;
    if (operation !== "MULTIPLY" && operation !== "ADD") return null;
    if (!Number.isFinite(ruleValue) || ruleValue < 0) return null;
    return { minPrice: Math.floor(minPrice), maxPrice: maxPrice === null ? null : Math.floor(maxPrice), operation: operation, value: ruleValue };
  }).filter(function (rule) { return rule !== null; }).sort(function (a, b) { return a.minPrice - b.minPrice; });
  return rules.length > 0 ? rules : DEFAULT_RULES;
}

function applyPriceRule(finalPrice, rule) {
  if (rule.operation === "MULTIPLY") return finalPrice * rule.value;
  return finalPrice + rule.value;
}

function roundPrice(price) {
  if (price <= 14000) return 14999;
  return Math.ceil(price / 5000) * 5000 - 1;
}

function calculateSellPrice(finalPrice, priceRules) {
  if (finalPrice <= 0) return 0;
  var rules = normalizePriceRules(priceRules);
  var matchedRule = rules.find(function (rule) {
    return finalPrice >= rule.minPrice && (rule.maxPrice === null || finalPrice <= rule.maxPrice);
  });
  var rawSellPrice = matchedRule ? applyPriceRule(finalPrice, matchedRule) : finalPrice;
  return roundPrice(rawSellPrice);
}

/* ─── Messaging ─── */

function sendToTab(tabId, action, payload) {
  return new Promise(function (resolve, reject) {
    chrome.tabs.sendMessage(tabId, Object.assign({ action: action }, payload || {}), function (response) {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(response);
    });
  });
}

function isConnectionError(message) {
  return /Receiving end does not exist|Could not establish connection/i.test(
    String(message || "")
  );
}

async function sendMessageToContent(action, payload) {
  var tabs = await chrome.tabs.query({ active: true });
  var tab = (tabs || []).find(function (item) {
    return (
      item &&
      item.id &&
      typeof item.url === "string" &&
      item.url.startsWith("https://www.bigseller.com/web/listing/")
    );
  });

  if (!tab) {
    throw new Error("Buka halaman edit listing BigSeller terlebih dahulu.");
  }

  try {
    return await sendToTab(tab.id, action, payload);
  } catch (error) {
    if (!isConnectionError(error.message)) throw error;

    // Content script belum terpasang (halaman dibuka sebelum extension
    // di-load / di-reload). Pasang sekarang, lalu ulangi sekali.
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["features/price-updater/content.js"]
    });

    try {
      return await sendToTab(tab.id, action, payload);
    } catch (retryError) {
      throw new Error(
        "Halaman BigSeller belum siap. Muat ulang halaman lalu coba lagi."
      );
    }
  }
}

function sendMessageToBackground(action, payload) {
  return new Promise(function (resolve, reject) {
    chrome.runtime.sendMessage(Object.assign({ action: action }, payload || {}), function (response) {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(response);
    });
  });
}

async function loadConfig() {
  return await chrome.storage.local.get(null);
}

async function saveConfig(config) {
  await chrome.storage.local.set(config);
}

/* ─── Stepper ─── */

function updateStepper(step) {
  for (var i = 1; i <= 3; i++) {
    var indicator = $("stepIndicator" + i);
    var circle = indicator ? indicator.querySelector(".step-circle") : null;
    var label = indicator ? indicator.querySelector(".step-label") : null;
    if (!circle) continue;

    circle.className = "step-circle";
    if (i < step) {
      circle.classList.add("completed");
      if (indicator) indicator.className = "step-item completed";
    } else if (i === step) {
      circle.classList.add("active");
      if (indicator) indicator.className = "step-item active";
    } else {
      circle.classList.add("pending");
      if (indicator) indicator.className = "step-item";
    }
  }

  for (var c = 1; c <= 2; c++) {
    var conn = $("connector" + c);
    if (!conn) continue;
    conn.className = "step-connector";
    if (c < step) conn.classList.add("completed");
    else if (c === step - 1) conn.classList.add("active");
  }
}

/* ─── Scan ─── */

async function handleScan() {
  hide($("step-fetch"));
  hide($("step-summary"));
  hide($("step-results"));
  hide($("step-apply"));
  updateStepper(1);

  try {
    var resp = await sendMessageToContent("scanSkus");
    if (!resp || !resp.skus || resp.skus.length === 0) {
      setStatus($("scanStatus"), "Tidak ada SKU ditemukan");
      return;
    }
    state.skus = resp.skus;
    setStatus($("scanStatus"), resp.skus.length + " SKU ditemukan");
    show($("step-fetch"));
    updateStepper(2);
  } catch (e) {
    setStatus($("scanStatus"), "Gagal: " + e.message);
  }
}

/* ─── Fetch ─── */

async function handleFetch() {
  hide($("step-summary"));
  hide($("step-results"));
  hide($("step-apply"));
  setStatus($("fetchStatus"), "Mengambil harga...");
  show($("fetchProgress"));
  show($("fetchSpinner"));
  $("fetchProgressFill").style.width = "0%";

  try {
    var config = await loadConfig();

    /* Parse composite SKU patterns */
    var parsedItems = state.skus.map(function (s) {
      return { original: s, parsed: parseSkuPattern(s.sku) };
    });

    /* Collect all individual SKUs (deduplicated) */
    var individualSkus = [];
    parsedItems.forEach(function (item) {
      if (item.parsed) {
        item.parsed.allIndividualSkus.forEach(function (sku) {
          if (individualSkus.indexOf(sku) === -1) individualSkus.push(sku);
        });
      } else {
        var upper = item.original.sku.toUpperCase();
        if (individualSkus.indexOf(upper) === -1) individualSkus.push(upper);
      }
    });

    if (individualSkus.length === 0) {
      setStatus($("fetchStatus"), "Tidak ada SKU untuk dicari");
      hide($("fetchProgress"));
      hide($("fetchSpinner"));
      return;
    }

    $("fetchProgressFill").style.width = "30%";

    var resp = await sendMessageToBackground("fetchPrices", { skus: individualSkus });

    if (!resp || !resp.results) {
      setStatus($("fetchStatus"), "Gagal mendapat respons");
      hide($("fetchProgress"));
      hide($("fetchSpinner"));
      return;
    }

    $("fetchProgressFill").style.width = "70%";

    /* Build price map from individual results */
    var priceMap = {};
    resp.results.forEach(function (r) {
      if (r.status === "FOUND" || r.status === "DUPLICATE_SKIPPED") {
        priceMap[r.sku.toUpperCase()] = r.finalPrice;
      }
    });

    /* Compute final results for each original SKU */
    var rules = config.jmPriceRules;
    var results = [];

    parsedItems.forEach(function (item) {
      var orig = item.original;

      if (item.parsed) {
        var combinedFinal = combinePrice(item.parsed.components, priceMap);
        var sellPrice = combinedFinal > 0 ? calculateSellPrice(combinedFinal, rules) : 0;
        results.push({
          sku: orig.sku,
          variant: orig.variant || "-",
          rowIndex: orig.rowIndex,
          finalPrice: combinedFinal,
          sellPrice: sellPrice,
          currentPrice: orig.currentPrice || 0,
          status: combinedFinal > 0 ? "FOUND" : "NOT_FOUND"
        });
      } else {
        var bgResult = null;
        for (var k = 0; k < resp.results.length; k++) {
          if (resp.results[k].sku.toUpperCase() === orig.sku.toUpperCase()) {
            bgResult = resp.results[k];
            break;
          }
        }
        if (!bgResult) bgResult = { status: "NOT_FOUND", finalPrice: 0, sellPrice: 0 };
        results.push({
          sku: orig.sku,
          variant: orig.variant || "-",
          rowIndex: orig.rowIndex,
          finalPrice: bgResult.finalPrice,
          sellPrice: bgResult.sellPrice,
          currentPrice: orig.currentPrice || 0,
          status: bgResult.status
        });
      }
    });

    state.results = results;

    $("fetchProgressFill").style.width = "100%";

    setTimeout(function () {
      setStatus($("fetchStatus"), "Selesai (" + results.length + " SKU)");
      hide($("fetchProgress"));
      hide($("fetchSpinner"));
      renderSummary(results);
      renderResults(results);
      show($("step-summary"));
      show($("step-results"));
      show($("step-apply"));
      updateStepper(3);
    }, 300);

  } catch (e) {
    setStatus($("fetchStatus"), "Gagal: " + e.message);
    hide($("fetchProgress"));
    hide($("fetchSpinner"));
  }
}

/* ─── Summary ─── */

function renderSummary(results) {
  var found = 0, naik = 0, tetap = 0, gagal = 0, baru = 0;

  results.forEach(function (r) {
    if (r.status === "FOUND" || r.status === "DUPLICATE_SKIPPED") {
      found++;
      if (r.currentPrice === 0) {
        baru++;
      } else if (r.sellPrice > r.currentPrice) {
        naik++;
      } else {
        tetap++;
      }
    } else {
      gagal++;
    }
  });

  var html = '';
  html += '<div class="summary-item"><span class="summary-icon purple">&#9679;</span><span>Ditemukan</span><span class="summary-value purple">' + found + '</span></div>';
  html += '<div class="summary-item"><span class="summary-icon" style="color:#16a34a">&#9650;</span><span>Naik</span><span class="summary-value green">' + naik + '</span></div>';
  if (baru > 0) {
    html += '<div class="summary-item"><span class="summary-icon" style="color:#1d4ed8">&#9733;</span><span>Baru</span><span class="summary-value" style="color:#1d4ed8">' + baru + '</span></div>';
  }
  html += '<div class="summary-item"><span class="summary-icon gray">&#9472;</span><span>Tetap</span><span class="summary-value gray">' + tetap + '</span></div>';
  if (gagal > 0) {
    html += '<div class="summary-item"><span class="summary-icon red">&#10007;</span><span>Gagal</span><span class="summary-value red">' + gagal + '</span></div>';
  }

  $("summaryCard").innerHTML = html;
}

/* ─── Render Results ─── */

function getRowStatus(r) {
  if (r.status !== "FOUND" && r.status !== "DUPLICATE_SKIPPED") {
    return { label: "Gagal", cls: "badge-red", icon: "&#10007;" };
  }
  if (!r.finalPrice || r.finalPrice <= 0) {
    return { label: "Gagal", cls: "badge-red", icon: "&#10007;" };
  }
  if (r.currentPrice === 0) {
    return { label: "Baru", cls: "badge-blue", icon: "&#9733;" };
  }
  if (r.sellPrice > r.currentPrice) {
    return { label: "Naik", cls: "badge-green", icon: "&#9650;" };
  }
  return { label: "Tetap", cls: "badge-gray", icon: "&#9472;" };
}

function getChangeIcon(r) {
  if (r.status !== "FOUND" && r.status !== "DUPLICATE_SKIPPED") return '<span style="color:#dc2626">&#10007;</span>';
  if (!r.finalPrice || r.finalPrice <= 0) return '<span style="color:#dc2626">&#10007;</span>';
  if (r.currentPrice === 0) return '<span style="color:#1d4ed8">&#9733;</span>';
  if (r.sellPrice > r.currentPrice) return '<span style="color:#16a34a">&#9650;</span>';
  return '<span style="color:#94a3b8">&#9472;</span>';
}

function renderResults(results) {
  var tbody = $("resultsBody");
  tbody.innerHTML = "";

  results.forEach(function (r) {
    var statusInfo = getRowStatus(r);
    var changeIcon = getChangeIcon(r);
    var beforePrice = r.currentPrice > 0 ? formatPrice(r.currentPrice) : "-";
    var afterPrice = r.sellPrice > 0 ? formatPrice(r.sellPrice) : "-";

    var tr = document.createElement("tr");
    tr.innerHTML = [
      '<td class="cell-sku" title="' + r.sku + '">' + r.sku + '</td>',
      '<td class="cell-variant" title="' + (r.variant || "") + '">' + (r.variant || "-") + '</td>',
      '<td class="cell-price before">' + beforePrice + '</td>',
      '<td class="cell-price after">' + afterPrice + '</td>',
      '<td class="cell-change">' + changeIcon + '</td>',
      '<td><span class="badge ' + statusInfo.cls + '">' + statusInfo.icon + ' ' + statusInfo.label + '</span></td>'
    ].join("");
    tbody.appendChild(tr);
  });
}

/* ─── Apply ─── */

async function handleApply() {
  var prices = {};
  var count = 0;

  state.results.forEach(function (r) {
    if ((r.status === "FOUND" || r.status === "DUPLICATE_SKIPPED") && r.sellPrice > 0) {
      if (r.currentPrice === 0 || r.sellPrice > r.currentPrice) {
        prices[r.sku.toUpperCase()] = {
          sellPrice: r.sellPrice,
          finalPrice: r.finalPrice,
          currentPrice: r.currentPrice || 0
        };
        count++;
      }
    }
  });

  if (count === 0) {
    setStatus($("applyStatus"), "Tidak ada harga yang perlu diupdate");
    return;
  }

  try {
    var resp = await sendMessageToContent("applyPrices", { prices: prices });
    setStatus($("applyStatus"), (resp ? resp.updated : 0) + " harga berhasil diupdate");
    // Refresh scan after apply
    setTimeout(handleScan, 1500);
  } catch (e) {
    setStatus($("applyStatus"), "Gagal: " + e.message);
  }
}

/* ─── Settings ─── */

function renderRules(rules) {
  var list = $("rulesList");
  list.innerHTML = "";
  rules.forEach(function (rule, i) {
    var row = document.createElement("div");
    row.className = "rule-row";
    row.innerHTML = [
      '<input type="number" class="rule-min input-xs" value="' + rule.minPrice + '" placeholder="Min" />',
      '<input type="number" class="rule-max input-xs" value="' + (rule.maxPrice !== null ? rule.maxPrice : "") + '" placeholder="Max" />',
      '<select class="rule-op">',
      '<option value="MULTIPLY"' + (rule.operation === "MULTIPLY" ? " selected" : "") + '>x</option>',
      '<option value="ADD"' + (rule.operation === "ADD" ? " selected" : "") + '>+</option>',
      '</select>',
      '<input type="number" class="rule-val input-xs" value="' + rule.value + '" placeholder="Nilai" />',
      '<button class="btn-link btn-xs rule-del" data-index="' + i + '">&times;</button>'
    ].join("");
    list.appendChild(row);
  });
}

function collectRulesFromUI() {
  var rows = $("rulesList").querySelectorAll(".rule-row");
  var rules = [];
  rows.forEach(function (row) {
    var min = parseFloat(row.querySelector(".rule-min").value);
    var maxVal = row.querySelector(".rule-max").value;
    var max = maxVal === "" ? null : parseFloat(maxVal);
    var op = row.querySelector(".rule-op").value;
    var val = parseFloat(row.querySelector(".rule-val").value);
    if (isNaN(min)) return;
    if (isNaN(val)) return;
    rules.push({ minPrice: min, maxPrice: max, operation: op, value: val });
  });
  return rules;
}

async function initSettings() {
  var config = await loadConfig();
  var rules = config.jmPriceRules || DEFAULT_RULES;

  if (config.jmRequestTimeout) $("settingTimeout").value = config.jmRequestTimeout;
  if (config.jmBatchSize) $("settingBatchSize").value = config.jmBatchSize;

  renderRules(rules);

  $("rulesList").addEventListener("click", function (e) {
    if (e.target.classList.contains("rule-del")) {
      var idx = parseInt(e.target.dataset.index);
      var rules = collectRulesFromUI();
      rules.splice(idx, 1);
      renderRules(rules);
    }
  });

  $("addRuleBtn").addEventListener("click", function () {
    var rules = collectRulesFromUI();
    rules.push({ minPrice: 0, maxPrice: null, operation: "MULTIPLY", value: 2 });
    renderRules(rules);
  });

  $("saveSettingsBtn").addEventListener("click", async function () {
    var config = {
      jmRequestTimeout: parseInt($("settingTimeout").value) || 10000,
      jmBatchSize: parseInt($("settingBatchSize").value) || 20,
      jmPriceRules: collectRulesFromUI(),
    };
    await saveConfig(config);
    setStatus($("settingsStatus"), "Tersimpan");
    setTimeout(function () { setStatus($("settingsStatus"), ""); }, 2000);
  });
}

/* ─── Init ─── */

$("scanBtn").addEventListener("click", handleScan);
$("fetchBtn").addEventListener("click", handleFetch);
$("applyBtn").addEventListener("click", handleApply);

$("settingsToggle").addEventListener("click", function () {
  $("settingsPanel").classList.toggle("hidden");
  this.classList.toggle("open");
});

initSettings();
