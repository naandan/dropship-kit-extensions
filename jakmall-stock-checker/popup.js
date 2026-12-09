(function () {
  "use strict";

  const S = globalThis.JKMStock;
  if (!S) return;

  const branchGroupsEl = document.getElementById("branchGroups");
  const thresholdEl = document.getElementById("threshold");
  const cacheInfoEl = document.getElementById("cacheInfo");
  const clearCacheBtn = document.getElementById("clearCache");
  const pickInfoEl = document.getElementById("pickInfo");
  const clearPicksBtn = document.getElementById("clearPicks");
  const saveStatusEl = document.getElementById("saveStatus");

  let saveStatusTimer = null;

  function flashSaved(message) {
    saveStatusEl.textContent = message || "Tersimpan";
    saveStatusEl.classList.add("show");
    clearTimeout(saveStatusTimer);
    saveStatusTimer = setTimeout(function () {
      saveStatusEl.classList.remove("show");
    }, 1200);
  }

  function renderThresholds(selected) {
    thresholdEl.innerHTML = "";

    for (const option of S.THRESHOLD_OPTIONS) {
      const el = document.createElement("option");
      el.value = String(option.value);
      el.textContent = option.label;
      if (option.value === selected) el.selected = true;
      thresholdEl.appendChild(el);
    }
  }

  function renderBranches(config) {
    branchGroupsEl.innerHTML = "";
    const selected = new Set(
      config.branches.map(function (name) {
        return S.normalizeBranchName(name);
      })
    );

    for (const category of S.BRANCH_CATEGORIES) {
      const branches = S.JAKARTANOTEBOOK_BRANCHES.filter(function (branch) {
        return branch.category === category.key;
      });

      if (!branches.length) continue;

      const group = document.createElement("div");
      group.className = "branch-group";
      group.appendChild(
        Object.assign(document.createElement("p"), {
          className: "branch-group-label",
          textContent: category.label,
        })
      );

      for (const branch of branches) {
        const label = document.createElement("label");
        label.className = "branch-option";

        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = branch.name;
        input.checked = selected.has(S.normalizeBranchName(branch.name));

        const text = document.createElement("span");
        text.textContent = branch.short + " \u00b7 " + branch.name;

        label.append(input, text);
        group.appendChild(label);
      }

      branchGroupsEl.appendChild(group);
    }
  }

  function collectConfig() {
    const branches = [];
    for (const input of branchGroupsEl.querySelectorAll(
      'input[type="checkbox"]'
    )) {
      if (input.checked) branches.push(input.value);
    }

    return {
      branches: branches.length ? branches : S.DEFAULT_TARGET_BRANCHES.slice(),
      threshold: Number(thresholdEl.value),
    };
  }

  async function saveConfig() {
    const collected = collectConfig();
    const config = S.normalizeConfig(collected);
    await chrome.storage.local.set({ [S.CONFIG_KEY]: config });

    // Semua cabang tidak boleh kosong; tampilkan kembali pilihan default.
    if (!collected.branches.length) {
      renderThresholds(config.threshold);
      renderBranches(config);
    }

    flashSaved();
  }

  async function updateCacheInfo() {
    let data;
    try {
      data = await chrome.storage.local.get(S.CACHE_KEY);
    } catch (_) {
      data = {};
    }

    const cache = data && data[S.CACHE_KEY];
    const count =
      cache && typeof cache === "object" && !Array.isArray(cache)
        ? Object.keys(cache).length
        : 0;

    cacheInfoEl.textContent =
      count === 0 ? "Belum ada SKU di cache" : count + " SKU tersimpan";
  }

  async function updatePickInfo() {
    let data;
    try {
      data = await chrome.storage.local.get(S.PICKS_KEY);
    } catch (_) {
      data = {};
    }

    const picks = data && data[S.PICKS_KEY];
    const count =
      picks && typeof picks === "object" && !Array.isArray(picks)
        ? Object.keys(picks).length
        : 0;

    pickInfoEl.textContent = count
      ? count + " cabang ditandai"
      : "Belum ada penanda";
    clearPicksBtn.disabled = count === 0;
  }

  async function load() {
    let data;
    try {
      data = await chrome.storage.local.get(S.CONFIG_KEY);
    } catch (_) {
      data = {};
    }

    const config = S.normalizeConfig(data[S.CONFIG_KEY]);
    renderThresholds(config.threshold);
    renderBranches(config);
    await Promise.all([updateCacheInfo(), updatePickInfo()]);
  }

  thresholdEl.addEventListener("change", saveConfig);

  branchGroupsEl.addEventListener("change", function (event) {
    if (!event.target || event.target.type !== "checkbox") return;
    saveConfig();
  });

  clearCacheBtn.addEventListener("click", async function () {
    await chrome.storage.local.remove(S.CACHE_KEY);
    await updateCacheInfo();
    flashSaved("Cache dibersihkan");
  });

  clearPicksBtn.addEventListener("click", async function () {
    await chrome.storage.local.remove(S.PICKS_KEY);
    await updatePickInfo();
    flashSaved("Penanda dibersihkan");
  });

  load();
})();
