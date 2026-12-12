/**
 * Modul stok JakartaNotebook untuk semua Dropship Kit.
 *
 * Sumber tunggal untuk:
 * - daftar 16 cabang JakartaNotebook,
 * - normalisasi SKU / cabang / nomor WA,
 * - parsing "Sisa N" dan SKU gabungan ("A/B"),
 * - evaluasi status stok (Jakmall Stock Checker),
 * - evaluasi qty stok masuk (BigSeller JN Stock Filler),
 * - pengecekan ketersediaan per qty (Resi WA).
 *
 * Tetap berupa script klasik dan mengekspos `globalThis.JNStock` supaya bisa
 * dipakai content script, popup, maupun service worker (`importScripts`).
 */
(function (global) {
  "use strict";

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

  const DEFAULT_QTY = 299;
  const MAX_QTY = 99999999;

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

  function branchShort(name) {
    return (
      BRANCH_SHORT_MAP.get(normalizeBranchName(name)) || normalizeSku(name)
    );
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

  /**
   * Pecah SKU gabungan seperti "7COT1DBL/7CHTADBL" menjadi daftar SKU.
   * Prefix qty ("2-7RHXI7BK") hanya dibuang kalau sisanya masih >= 7 karakter.
   */
  function parseSkuList(value) {
    const text = String(value == null ? "" : value);
    const out = [];
    const seen = new Set();

    for (let part of text.split("/")) {
      const stripped = part.replace(/^\s*\d+\s*-\s*/, "");
      if (stripped.trim().length >= 7) part = stripped;

      const sku = normalizeSku(part);
      if (!sku || seen.has(sku)) continue;
      seen.add(sku);
      out.push(sku);
    }

    return out;
  }

  function parseRemainingCount(text) {
    const match = String(text == null ? "" : text).match(/Sisa\s+(\d+)/i);
    return match ? parseInt(match[1], 10) : -1;
  }

  function normalizeQty(value, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 1) {
      return fallback == null ? DEFAULT_QTY : fallback;
    }
    return Math.min(MAX_QTY, Math.floor(number));
  }

  /**
   * Cabang ready bila bisa memenuhi qty pesanan.
   * - TERSEDIA selalu ready.
   * - TERSISA butuh "Sisa N" >= minQty.
   * - HABIS / PRE_ORDER tidak ready.
   */
  function isBranchAvailable(branch, minQty) {
    if (!branch) return false;

    const type = String(branch.type || "").toUpperCase();
    const qty = typeof minQty === "number" && minQty > 0 ? minQty : 1;

    if (type === "TERSEDIA") return true;

    if (type === "TERSISA") {
      return parseRemainingCount(branch.text) >= qty;
    }

    if (type === "HABIS" || type === "PRE_ORDER") return false;

    return branch.isAvailable === true;
  }

  /**
   * Versi ambang untuk Jakmall Stock Checker:
   * threshold < 0 berarti hanya TERSEDIA yang dihitung.
   * threshold 0 tetap kompatibel dengan perilaku lama (TERSISA "Sisa 0" ready).
   */
  function isBranchAvailableByThreshold(branch, threshold) {
    const value = typeof threshold === "number" ? threshold : -1;

    if (value === 0) {
      if (!branch) return false;

      const type = String(branch.type || "").toUpperCase();

      if (type === "TERSEDIA") return true;
      if (type === "TERSISA") return parseRemainingCount(branch.text) >= 0;
      if (type === "HABIS" || type === "PRE_ORDER") return false;

      return branch.isAvailable === true;
    }

    return isBranchAvailable(branch, value < 0 ? Infinity : value);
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

  function rankValue(branch, available) {
    if (available) {
      return 1000 + Math.max(0, parseRemainingCount(branch.text));
    }

    const type = String(branch.type || "").toUpperCase();
    if (type === "TERSISA") {
      return 500 + Math.max(0, parseRemainingCount(branch.text));
    }
    if (type === "PRE_ORDER") return 300;
    if (type === "HABIS") return 200;

    return 100;
  }

  function branchRank(branch, minQty) {
    return rankValue(branch, isBranchAvailable(branch, minQty));
  }

  function branchRankByThreshold(branch, threshold) {
    return rankValue(branch, isBranchAvailableByThreshold(branch, threshold));
  }

  function dedupeBy(branches, rankFn) {
    const map = new Map();

    for (const branch of branches || []) {
      if (!branch || !branch.name) continue;

      const key = normalizeBranchName(branch.name);
      const existing = map.get(key);

      if (!existing || rankFn(branch) > rankFn(existing)) {
        map.set(key, branch);
      }
    }

    return Array.from(map.values());
  }

  /**
   * Beberapa varian bisa muncul dengan nama cabang yang sama. Simpan satu
   * entri per cabang, ambil yang paling bagus.
   */
  function dedupeBranches(branches, minQty) {
    return dedupeBy(branches, function (branch) {
      return branchRank(branch, minQty);
    });
  }

  function dedupeBranchesByThreshold(branches, threshold) {
    return dedupeBy(branches, function (branch) {
      return branchRankByThreshold(branch, threshold);
    });
  }

  function normalizeBranchSelection(source, fallback) {
    const selected = new Set();

    if (Array.isArray(source.branches)) {
      for (const branch of source.branches) {
        selected.add(normalizeBranchName(branch));
      }
    }

    const branches = BRANCH_NAMES.filter(function (name) {
      return selected.has(normalizeBranchName(name));
    });

    return branches.length ? branches : fallback.slice();
  }

  /** Konfigurasi Jakmall Stock Checker: cabang target + ambang TERSISA. */
  function normalizeJkmConfig(value) {
    const source = value && typeof value === "object" ? value : {};
    const branches = normalizeBranchSelection(source, DEFAULT_TARGET_BRANCHES);
    const threshold = Number(source.threshold);

    return {
      branches: branches,
      threshold: THRESHOLD_VALUES.indexOf(threshold) >= 0 ? threshold : -1,
    };
  }

  /** Konfigurasi BigSeller JN Stock Filler: cabang target + qty default. */
  function normalizeBsjnConfig(value) {
    const source = value && typeof value === "object" ? value : {};

    return {
      branches: normalizeBranchSelection(source, DEFAULT_TARGET_BRANCHES),
      defaultQty: normalizeQty(source.defaultQty, DEFAULT_QTY),
    };
  }

  /** Konfigurasi Resi WA: semua cabang default + nomor WA per cabang. */
  function normalizeBranchPhoneConfig(value) {
    const source = value && typeof value === "object" ? value : {};
    const branches = normalizeBranchSelection(source, BRANCH_NAMES);
    const phones = {};
    const sourcePhones =
      source.phones && typeof source.phones === "object" ? source.phones : {};

    for (const name of BRANCH_NAMES) {
      const raw = sourcePhones[name];
      if (typeof raw === "string" && raw.trim()) {
        phones[name] = raw.trim();
      }
    }

    return {
      branches: branches,
      phones: phones,
    };
  }

  /** Normalisasi nomor WA ke format 62... */
  function normalizePhone(value) {
    const digits = String(value == null ? "" : value).replace(/\D+/g, "");

    if (!digits) return "";
    if (digits.slice(0, 2) === "62") return digits;
    if (digits.charAt(0) === "0") return "62" + digits.slice(1);
    if (digits.charAt(0) === "8") return "62" + digits;

    return digits;
  }

  /** Status satu SKU untuk Jakmall Stock Checker. */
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

    const cfg = normalizeJkmConfig(config);
    const targetNames = new Set(
      cfg.branches.map(function (name) {
        return normalizeBranchName(name);
      })
    );

    const hasAvailable = branches.some(function (branch) {
      if (!targetNames.has(normalizeBranchName(branch.name))) return false;
      return isBranchAvailableByThreshold(branch, cfg.threshold);
    });

    return {
      status: hasAvailable ? "AVAILABLE" : "OUT_OF_STOCK",
      reason: null,
    };
  }

  /**
   * Qty stok masuk untuk satu SKU (BigSeller JN Stock Filler).
   * - Ada cabang TERSEDIA -> qty default.
   * - Tidak ada TERSEDIA, ada TERSISA -> Sisa tertinggi.
   * - Selain itu -> qty null.
   */
  function evaluateBsjnStock(raw, config) {
    if (!raw || raw.matched === false) {
      return {
        status: "NOT_FOUND",
        qty: null,
        branchName: null,
        branchShort: null,
        label: "Tidak ditemukan",
      };
    }

    if (raw.isActive === false) {
      return {
        status: "INACTIVE",
        qty: null,
        branchName: null,
        branchShort: null,
        label: "Nonaktif",
      };
    }

    const cfg = normalizeBsjnConfig(config);
    const targetNames = new Set(
      cfg.branches.map(function (name) {
        return normalizeBranchName(name);
      })
    );

    const branches = Array.isArray(raw.branches) ? raw.branches : [];
    let tersediaBranch = null;
    let limitedBranch = null;
    let limitedQty = 0;

    for (const branch of branches) {
      if (!branch || !targetNames.has(normalizeBranchName(branch.name))) {
        continue;
      }

      const type = String(branch.type || "").toUpperCase();

      if (type === "TERSEDIA") {
        if (!tersediaBranch) tersediaBranch = branch;
        continue;
      }

      if (type === "TERSISA") {
        const sisa = parseRemainingCount(branch.text);
        if (sisa > 0 && sisa > limitedQty) {
          limitedQty = sisa;
          limitedBranch = branch;
        }
      }
    }

    if (tersediaBranch) {
      return {
        status: "AVAILABLE",
        qty: cfg.defaultQty,
        branchName: tersediaBranch.name,
        branchShort: branchShort(tersediaBranch.name),
        label: "Tersedia",
      };
    }

    if (limitedBranch) {
      return {
        status: "LIMITED",
        qty: limitedQty,
        branchName: limitedBranch.name,
        branchShort: branchShort(limitedBranch.name),
        label: limitedBranch.text || "Sisa " + limitedQty,
      };
    }

    return {
      status: "OUT_OF_STOCK",
      qty: null,
      branchName: null,
      branchShort: null,
      label: "Habis",
    };
  }

  /**
   * Evaluasi satu baris yang bisa berisi beberapa SKU (dipisah "/").
   * Prioritas: TERSEDIA (qty default) > Sisa tertinggi.
   */
  function evaluateBsjnSkus(items, config) {
    const cfg = normalizeBsjnConfig(config);

    const parts = (items || []).map(function (item) {
      const evaluation = evaluateBsjnStock(item ? item.raw : null, cfg);

      return {
        sku: item && item.sku ? normalizeSku(item.sku) : "",
        raw: item ? item.raw : null,
        status: evaluation.status,
        qty: evaluation.qty,
        branchName: evaluation.branchName,
        branchShort: evaluation.branchShort,
        label: evaluation.label,
      };
    });

    const ready = parts.filter(function (part) {
      return part.qty != null;
    });
    const available = ready.filter(function (part) {
      return part.status === "AVAILABLE";
    });
    const limited = ready.filter(function (part) {
      return part.status === "LIMITED";
    });

    let chosen = null;

    if (available.length) {
      chosen = available[0];
    } else if (limited.length) {
      chosen = limited[0];
      for (const part of limited) {
        if (part.qty > chosen.qty) chosen = part;
      }
    }

    if (chosen) {
      return {
        status: chosen.status,
        qty: chosen.qty,
        branchName: chosen.branchName,
        branchShort: chosen.branchShort,
        chosenSku: chosen.sku,
        readyCount: ready.length,
        total: parts.length,
        parts: parts,
        label: chosen.label,
      };
    }

    let status = "NOT_FOUND";
    if (
      parts.some(function (part) {
        return part.status === "OUT_OF_STOCK";
      })
    ) {
      status = "OUT_OF_STOCK";
    } else if (
      parts.some(function (part) {
        return part.status === "INACTIVE";
      })
    ) {
      status = "INACTIVE";
    }

    return {
      status: status,
      qty: null,
      branchName: null,
      branchShort: null,
      chosenSku: null,
      readyCount: 0,
      total: parts.length,
      parts: parts,
      label:
        status === "OUT_OF_STOCK"
          ? "Habis"
          : status === "INACTIVE"
          ? "Nonaktif"
          : "Tidak ditemukan",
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

  global.JNStock = {
    BRANCH_CATEGORIES: BRANCH_CATEGORIES,
    JAKARTANOTEBOOK_BRANCHES: JAKARTANOTEBOOK_BRANCHES,
    BRANCH_NAMES: BRANCH_NAMES,
    BRANCH_SHORT_MAP: BRANCH_SHORT_MAP,
    DEFAULT_TARGET_BRANCHES: DEFAULT_TARGET_BRANCHES,
    THRESHOLD_VALUES: THRESHOLD_VALUES,
    THRESHOLD_OPTIONS: THRESHOLD_OPTIONS,
    DEFAULT_QTY: DEFAULT_QTY,
    MAX_QTY: MAX_QTY,
    normalizeSku: normalizeSku,
    normalizeBranchName: normalizeBranchName,
    branchShort: branchShort,
    uniqueSkus: uniqueSkus,
    parseSkuList: parseSkuList,
    parseRemainingCount: parseRemainingCount,
    normalizeQty: normalizeQty,
    isBranchAvailable: isBranchAvailable,
    isBranchAvailableByThreshold: isBranchAvailableByThreshold,
    branchLabel: branchLabel,
    branchRank: branchRank,
    branchRankByThreshold: branchRankByThreshold,
    dedupeBranches: dedupeBranches,
    dedupeBranchesByThreshold: dedupeBranchesByThreshold,
    normalizeJkmConfig: normalizeJkmConfig,
    normalizeBsjnConfig: normalizeBsjnConfig,
    normalizeBranchPhoneConfig: normalizeBranchPhoneConfig,
    normalizePhone: normalizePhone,
    evaluateStatus: evaluateStatus,
    evaluateBsjnStock: evaluateBsjnStock,
    evaluateBsjnSkus: evaluateBsjnSkus,
    statusLabel: statusLabel,
    formatAge: formatAge,
  };
})(globalThis);
