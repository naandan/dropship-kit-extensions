/**
 * Logika stok JakartaNotebook yang dipakai bersama oleh background dan
 * content script.
 *
 * Di-port dari Stockline:
 *   web/lib/jakartanotebook/parser.ts
 *   web/lib/jakartanotebook/branches.ts
 *   web/lib/jakartanotebook/thresholds.ts
 *
 * File ini tidak mengambil data sendiri; ia hanya mengolah respons mentah
 * menjadi status AVAILABLE / OUT_OF_STOCK / NONAKTIF.
 */
(function (global) {
  "use strict";

  const CACHE_KEY = "jkmStock.cache.v1";
  const CONFIG_KEY = "jkmStock.config.v1";
  const PICKS_KEY = "jkmStock.picks.v1";
  const CACHE_TTL_MS = 30 * 60 * 1000;
  const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

  const BRANCH_CATEGORIES = [
    { key: "warehouse", label: "Gudang Online" },
    { key: "store", label: "Toko Jaknot" },
    { key: "pickup", label: "Pick N Go" },
  ];

  const JAKARTANOTEBOOK_BRANCHES = [
    { name: "Gudang Online Jakarta Barat", short: "GDO", category: "warehouse" },
    { name: "Jaknot Central Park Mall", short: "JKTB", category: "store" },
    { name: "Jaknot Benhil", short: "JKTP", category: "store" },
    { name: "Pick N Go Fatmawati Jaksel", short: "JKS", category: "pickup" },
    { name: "Jaknot Kelapa Gading", short: "JKTU", category: "store" },
    { name: "Jaknot Tangerang", short: "TNG", category: "store" },
    { name: "Pick N Go Galaxy Bekasi", short: "BKS", category: "pickup" },
    { name: "Pick N Go Grand Depok City", short: "DPK", category: "pickup" },
    { name: "Jaknot Cikupa", short: "CKP", category: "store" },
    { name: "Jaknot Bandung", short: "BDG", category: "store" },
    { name: "Jaknot Semarang", short: "SMG", category: "store" },
    { name: "Jaknot Yogyakarta", short: "YOG", category: "store" },
    { name: "Jaknot Surabaya Barat", short: "SBYB", category: "store" },
    { name: "Jaknot Surabaya Timur", short: "SBYT", category: "store" },
    { name: "Pick N Go Maricaya Makassar", short: "MKS", category: "pickup" },
    { name: "Jaknot Medan", short: "MDN", category: "store" },
  ];

  const BRANCH_NAMES = JAKARTANOTEBOOK_BRANCHES.map(function (branch) {
    return branch.name;
  });

  const BRANCH_SHORT_MAP = new Map(
    JAKARTANOTEBOOK_BRANCHES.map(function (branch) {
      return [normalizeBranchName(branch.name), branch.short];
    })
  );

  function branchShort(name) {
    return (
      BRANCH_SHORT_MAP.get(normalizeBranchName(name)) ||
      normalizeSku(name)
    );
  }

  const DEFAULT_TARGET_BRANCHES = [
    "Gudang Online Jakarta Barat",
    "Jaknot Central Park Mall",
    "Jaknot Benhil",
    "Jaknot Kelapa Gading",
    "Jaknot Tangerang",
    "Jaknot Cikupa",
  ];

  const THRESHOLD_VALUES = [-1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  const THRESHOLD_OPTIONS = [{ value: -1, label: "Hanya TERSEDIA" }].concat(
    THRESHOLD_VALUES.slice(1).map(function (value) {
      return { value: value, label: "Sisa \u2265 " + value };
    })
  );

  function normalizeSku(value) {
    return String(value == null ? "" : value)
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  function normalizeBranchName(value) {
    return String(value == null ? "" : value)
      .trim()
      .toLowerCase();
  }

  function uniqueSkus(values) {
    const seen = new Set();
    const result = [];

    for (const value of values || []) {
      const sku = normalizeSku(value);
      if (!sku || seen.has(sku)) continue;
      seen.add(sku);
      result.push(sku);
    }

    return result;
  }

  function parseRemainingCount(text) {
    const match = String(text == null ? "" : text).match(/Sisa\s+(\d+)/i);
    return match ? parseInt(match[1], 10) : -1;
  }

  /**
   * Sama dengan Stockline: TERSEDIA selalu tersedia, TERSISA hanya bila
   * jumlah sisa memenuhi threshold, HABIS/PRE_ORDER tidak tersedia.
   */
  function isBranchAvailable(branch, emptyThreshold) {
    if (!branch) return false;

    const type = String(branch.type || "").toUpperCase();
    const threshold =
      typeof emptyThreshold === "number" ? emptyThreshold : -1;

    if (type === "TERSEDIA") return true;

    if (type === "TERSISA") {
      if (threshold < 0) return false;
      return parseRemainingCount(branch.text) >= threshold;
    }

    if (type === "HABIS" || type === "PRE_ORDER") return false;

    return branch.isAvailable === true;
  }

  function branchLabel(branch) {
    if (!branch) return "\u2014";

    const type = String(branch.type || "").toUpperCase();
    if (type === "TERSEDIA") return "Tersedia";
    if (type === "TERSISA") return branch.text || "Sisa terbatas";
    if (type === "HABIS") return branch.text || "Habis";
    if (type === "PRE_ORDER") return "Pre-order";

    return branch.text || branch.type || "\u2014";
  }

  function branchRank(branch, threshold) {
    if (isBranchAvailable(branch, threshold)) {
      return 1000 + Math.max(0, parseRemainingCount(branch.text));
    }

    const type = String(branch.type || "").toUpperCase();
    if (type === "TERSISA") return 500 + Math.max(0, parseRemainingCount(branch.text));
    if (type === "PRE_ORDER") return 300;
    if (type === "HABIS") return 200;

    return 100;
  }

  /**
   * Untuk SKU yang cocok lewat group.code, beberapa varian bisa muncul dengan
   * nama cabang yang sama. Simpan satu entri per cabang, ambil yang terbaik.
   */
  function dedupeBranches(branches, threshold) {
    const map = new Map();

    for (const branch of branches || []) {
      if (!branch || !branch.name) continue;

      const key = normalizeBranchName(branch.name);
      const existing = map.get(key);

      if (
        !existing ||
        branchRank(branch, threshold) > branchRank(existing, threshold)
      ) {
        map.set(key, branch);
      }
    }

    return Array.from(map.values());
  }

  function normalizeConfig(value) {
    const source = value && typeof value === "object" ? value : {};
    const selected = new Set();

    if (Array.isArray(source.branches)) {
      for (const branch of source.branches) {
        selected.add(normalizeBranchName(branch));
      }
    }

    const branches = BRANCH_NAMES.filter(function (name) {
      return selected.has(normalizeBranchName(name));
    });

    const threshold = Number(source.threshold);

    return {
      branches: branches.length ? branches : DEFAULT_TARGET_BRANCHES.slice(),
      threshold: THRESHOLD_VALUES.indexOf(threshold) >= 0 ? threshold : -1,
    };
  }

  /**
   * Hitung status satu SKU dari data mentah hasil GraphQL.
   */
  function evaluateStatus(raw, config) {
    if (!raw || raw.matched === false) {
      return { status: "NONAKTIF", reason: "not_found" };
    }

    if (raw.isActive === false) {
      return { status: "NONAKTIF", reason: "inactive" };
    }

    const branches = Array.isArray(raw.branches) ? raw.branches : [];
    if (!branches.length) {
      return { status: "NONAKTIF", reason: "no_data" };
    }

    const cfg = normalizeConfig(config);
    const targetNames = new Set(
      cfg.branches.map(function (name) {
        return normalizeBranchName(name);
      })
    );

    const hasAvailable = branches.some(function (branch) {
      if (!targetNames.has(normalizeBranchName(branch.name))) return false;
      return isBranchAvailable(branch, cfg.threshold);
    });

    return {
      status: hasAvailable ? "AVAILABLE" : "OUT_OF_STOCK",
      reason: null,
    };
  }

  function statusLabel(status) {
    if (status === "AVAILABLE") return "Tersedia";
    if (status === "OUT_OF_STOCK") return "Habis";
    return "Nonaktif";
  }

  function formatAge(checkedAt) {
    if (!checkedAt) return "belum pernah";

    const diff = Date.now() - checkedAt;
    if (diff < 60 * 1000) return "baru saja";

    const minutes = Math.floor(diff / (60 * 1000));
    if (minutes < 60) return minutes + " mnt lalu";

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + " jam lalu";

    return Math.floor(hours / 24) + " hari lalu";
  }

  global.JKMStock = {
    CACHE_KEY: CACHE_KEY,
    CONFIG_KEY: CONFIG_KEY,
    PICKS_KEY: PICKS_KEY,
    CACHE_TTL_MS: CACHE_TTL_MS,
    CACHE_MAX_AGE_MS: CACHE_MAX_AGE_MS,
    BRANCH_CATEGORIES: BRANCH_CATEGORIES,
    JAKARTANOTEBOOK_BRANCHES: JAKARTANOTEBOOK_BRANCHES,
    BRANCH_NAMES: BRANCH_NAMES,
    BRANCH_SHORT_MAP: BRANCH_SHORT_MAP,
    DEFAULT_TARGET_BRANCHES: DEFAULT_TARGET_BRANCHES,
    THRESHOLD_VALUES: THRESHOLD_VALUES,
    THRESHOLD_OPTIONS: THRESHOLD_OPTIONS,
    normalizeSku: normalizeSku,
    normalizeBranchName: normalizeBranchName,
    branchShort: branchShort,
    uniqueSkus: uniqueSkus,
    parseRemainingCount: parseRemainingCount,
    isBranchAvailable: isBranchAvailable,
    branchLabel: branchLabel,
    branchRank: branchRank,
    dedupeBranches: dedupeBranches,
    normalizeConfig: normalizeConfig,
    evaluateStatus: evaluateStatus,
    statusLabel: statusLabel,
    formatAge: formatAge,
  };
})(globalThis);
