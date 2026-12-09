(function () {
  "use strict";

  const S = globalThis.BSJNStock;
  if (!S) return;

  const branchGroupsEl = document.getElementById("branchGroups");
  const defaultQtyEl = document.getElementById("defaultQty");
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
      defaultQty: Number(defaultQtyEl.value),
    };
  }

  async function saveConfig(reflectQty) {
    const collected = collectConfig();
    const config = S.normalizeConfig(collected);

    await chrome.storage.local.set({ [S.CONFIG_KEY]: config });

    if (reflectQty) {
      defaultQtyEl.value = String(config.defaultQty);
    }

    // Semua cabang tidak boleh kosong; tampilkan kembali pilihan default.
    if (!collected.branches.length) {
      renderBranches(config);
    }

    flashSaved();
  }

  async function load() {
    let data;
    try {
      data = await chrome.storage.local.get(S.CONFIG_KEY);
    } catch (_) {
      data = {};
    }

    const config = S.normalizeConfig(data[S.CONFIG_KEY]);
    defaultQtyEl.value = String(config.defaultQty);
    renderBranches(config);
  }

  let qtySaveTimer = null;

  defaultQtyEl.addEventListener("input", function () {
    clearTimeout(qtySaveTimer);
    qtySaveTimer = setTimeout(function () {
      saveConfig(false);
    }, 500);
  });

  defaultQtyEl.addEventListener("change", function () {
    clearTimeout(qtySaveTimer);
    saveConfig(true);
  });

  branchGroupsEl.addEventListener("change", function (event) {
    if (!event.target || event.target.type !== "checkbox") return;
    saveConfig();
  });

  load();
})();
