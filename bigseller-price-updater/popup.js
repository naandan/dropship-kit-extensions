var $ = function (id) { return document.getElementById(id); };

var state = {
  skus: [],
  results: [],
};

function show(el) {
  el.classList.remove("hidden");
}
function hide(el) {
  el.classList.add("hidden");
}

function setStatus(el, msg) {
  el.textContent = msg;
}

function formatPrice(num) {
  if (num === 0 || num === null || num === undefined) return "0";
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

var DEFAULT_RULES = [
  { minPrice: 0, maxPrice: 9999, operation: "MULTIPLY", value: 3 },
  { minPrice: 10000, maxPrice: 500000, operation: "MULTIPLY", value: 2 },
  { minPrice: 500001, maxPrice: null, operation: "ADD", value: 500000 },
];

function sendMessageToContent(action, payload) {
  return new Promise(function (resolve, reject) {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (!tabs || !tabs[0]) {
        reject(new Error("Tidak ada tab aktif"));
        return;
      }
      chrome.tabs.sendMessage(
        tabs[0].id,
        Object.assign({ action: action }, payload || {}),
        function (response) {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(response);
          }
        }
      );
    });
  });
}

function sendMessageToBackground(action, payload) {
  return new Promise(function (resolve, reject) {
    chrome.runtime.sendMessage(
      Object.assign({ action: action }, payload || {}),
      function (response) {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      }
    );
  });
}

async function loadConfig() {
  var result = await chrome.storage.local.get(null);
  return result;
}

async function saveConfig(config) {
  await chrome.storage.local.set(config);
}

function renderRules(rules) {
  var list = $("rulesList");
  list.innerHTML = "";
  rules.forEach(function (rule, i) {
    var row = document.createElement("div");
    row.className = "rule-row";
    row.innerHTML = [
      '<input type="number" class="rule-min input-xs" value="' +
        rule.minPrice +
        '" placeholder="Min" />',
      '<input type="number" class="rule-max input-xs" value="' +
        (rule.maxPrice !== null ? rule.maxPrice : "") +
        '" placeholder="Max" />',
      '<select class="rule-op">',
      '<option value="MULTIPLY" ' +
        (rule.operation === "MULTIPLY" ? "selected" : "") +
        ">x</option>",
      '<option value="ADD" ' +
        (rule.operation === "ADD" ? "selected" : "") +
        ">+</option>",
      "</select>",
      '<input type="number" class="rule-val input-xs" value="' +
        rule.value +
        '" placeholder="Nilai" />',
      '<button class="btn-link btn-xs rule-del" data-index="' +
        i +
        '">&times;</button>',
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

function getStatusLabel(status) {
  switch (status) {
    case "FOUND":
      return "Ditemukan";
    case "NOT_FOUND":
      return "Tidak Ditemukan";
    case "DUPLICATE_SKIPPED":
      return "Duplikat (Skip)";
    case "ERROR":
      return "Gagal Fetch";
    default:
      return status;
  }
}

function getStatusClass(status) {
  switch (status) {
    case "FOUND":
      return "tag-green";
    case "NOT_FOUND":
      return "tag-red";
    case "DUPLICATE_SKIPPED":
      return "tag-yellow";
    case "ERROR":
      return "tag-red";
    default:
      return "";
  }
}

function renderResults(results) {
  var tbody = $("resultsBody");
  tbody.innerHTML = "";

  var found = 0,
    notFound = 0,
    dup = 0,
    err = 0;
  results.forEach(function (r) {
    if (r.status === "FOUND") found++;
    else if (r.status === "NOT_FOUND") notFound++;
    else if (r.status === "DUPLICATE_SKIPPED") dup++;
    else if (r.status === "ERROR") err++;
  });

  $("resultsSummary").textContent =
    found +
    " ditemukan, " +
    dup +
    " duplikat, " +
    notFound +
    " tidak ditemukan, " +
    err +
    " error";

  results.forEach(function (r) {
    var tr = document.createElement("tr");
    tr.innerHTML = [
      '<td class="cell-sku">' + r.sku + "</td>",
      '<td class="cell-variant">' + (r.variant || "-") + "</td>",
      '<td class="cell-price">' + (r.finalPrice ? "Rp" + formatPrice(r.finalPrice) : "-") + "</td>",
      '<td class="cell-price">' + (r.sellPrice ? "Rp" + formatPrice(r.sellPrice) : "-") + "</td>",
      '<td><span class="tag ' +
        getStatusClass(r.status) +
        '">' +
        getStatusLabel(r.status) +
        "</span></td>",
    ].join("");
    tbody.appendChild(tr);
  });

  show($("step-results"));
  show($("step-apply"));
}

async function handleScan() {
  hide($("step-fetch"));
  hide($("step-results"));
  hide($("step-apply"));

  try {
    var resp = await sendMessageToContent("scanSkus");
    if (!resp || !resp.skus || resp.skus.length === 0) {
      setStatus($("scanStatus"), "Tidak ada SKU ditemukan");
      return;
    }
    state.skus = resp.skus;
    setStatus(
      $("scanStatus"),
      resp.skus.length + " SKU ditemukan"
    );
    show($("step-fetch"));
  } catch (e) {
    setStatus($("scanStatus"), "Gagal: " + e.message);
  }
}

async function handleFetch() {
  hide($("step-results"));
  hide($("step-apply"));
  setStatus($("fetchStatus"), "Mengambil harga...");
  show($("fetchProgress"));
  $("fetchProgressFill").style.width = "0%";

  try {
    var skuList = state.skus.map(function (s) {
      return s.sku;
    });

    var config = await loadConfig();
    var resp = await sendMessageToBackground("fetchPrices", {
      skus: skuList,
    });

    if (!resp || !resp.results) {
      setStatus($("fetchStatus"), "Gagal mendapat respons");
      hide($("fetchProgress"));
      return;
    }

    var results = resp.results;
    for (var i = 0; i < results.length; i++) {
      var skuItem = state.skus.find(function (s) {
        return s.sku.toUpperCase() === results[i].sku.toUpperCase();
      });
      if (skuItem) {
        results[i].variant = skuItem.variant;
        results[i].rowIndex = skuItem.rowIndex;
      }
    }

    state.results = results;
    setStatus(
      $("fetchStatus"),
      "Selesai (" + results.length + " SKU diproses)"
    );
    hide($("fetchProgress"));
    renderResults(results);
  } catch (e) {
    setStatus($("fetchStatus"), "Gagal: " + e.message);
    hide($("fetchProgress"));
  }
}

async function handleApply() {
  var prices = {};
  var count = 0;

  state.results.forEach(function (r) {
    if (r.status === "FOUND" && r.sellPrice > 0) {
      prices[r.sku.toUpperCase()] = {
        sellPrice: r.sellPrice,
        finalPrice: r.finalPrice,
      };
      count++;
    }
  });

  if (count === 0) {
    setStatus($("applyStatus"), "Tidak ada harga yang bisa diapply");
    return;
  }

  try {
    var resp = await sendMessageToContent("applyPrices", { prices: prices });
    setStatus(
      $("applyStatus"),
      (resp ? resp.updated : 0) + " harga berhasil diupdate"
    );
  } catch (e) {
    setStatus($("applyStatus"), "Gagal: " + e.message);
  }
}

async function initSettings() {
  var config = await loadConfig();
  var rules = config.jmPriceRules || DEFAULT_RULES;

  if (config.jmRequestTimeout) {
    $("settingTimeout").value = config.jmRequestTimeout;
  }
  if (config.jmBatchSize) {
    $("settingBatchSize").value = config.jmBatchSize;
  }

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
      jmBatchSize: parseInt($("settingBatchSize").value) || 5,
      jmPriceRules: collectRulesFromUI(),
    };
    await saveConfig(config);
    setStatus($("settingsStatus"), "Tersimpan");
    setTimeout(function () {
      setStatus($("settingsStatus"), "");
    }, 2000);
  });
}

$("scanBtn").addEventListener("click", handleScan);
$("fetchBtn").addEventListener("click", handleFetch);
$("applyBtn").addEventListener("click", handleApply);

$("settingsToggle").addEventListener("click", function () {
  $("settingsPanel").classList.toggle("hidden");
});

initSettings();
