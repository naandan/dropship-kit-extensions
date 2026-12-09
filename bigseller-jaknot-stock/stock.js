/**
 * Logika stok JakartaNotebook yang dipakai bersama oleh background, content
 * script, dan popup.
 *
 * Di-port dari extension `jakmall-stock-checker` (yang juga di-port dari
 * Stockline). Bedanya, file ini tidak memakai ambang "Sisa >= N": semua cabang
 * TERSISA dihitung supaya bisa mengambil jumlah sisa tertinggi.
 *
 * File ini tidak mengambil data sendiri; ia hanya mengolah respons mentah
 * GraphQL menjadi qty yang akan diisi ke input stok masuk BigSeller.
 */
(function (global) {
  "use strict";

  const CONFIG_KEY = "bsjnStock.config.v1";
  const DEFAULT_QTY = 299;
  const MAX_QTY = 99999999;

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
      BRANCH_SHORT_MAP.get(normalizeBranchName(name)) ||
      normalizeSku(name)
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
   * Prefix qty (contoh "2-7RHXI7BK") hanya dibuang kalau sisa SKU-nya masih
   * masuk akal (7 karakter atau lebih).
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

    return {
      branches: branches.length ? branches : DEFAULT_TARGET_BRANCHES.slice(),
      defaultQty: normalizeQty(source.defaultQty, DEFAULT_QTY),
    };
  }

  /**
   * Hitung qty stok masuk dari satu SKU.
   *
   * - Ada cabang TERSEDIA -> pakai qty default (299/399/...).
   * - Tidak ada TERSEDIA, ada TERSISA -> pakai Sisa tertinggi.
   * - Selain itu -> qty null (input dibiarkan kosong).
   */
  function evaluateStock(raw, config) {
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

    const cfg = normalizeConfig(config);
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
   *
   * Aturan pilihan:
   * - Kalau ada SKU dengan cabang TERSEDIA -> pakai qty default.
   * - Kalau tidak ada, ambil Sisa tertinggi di antara SKU yang ready.
   * - SKU yang tidak ready diabaikan; kalau semuanya tidak ready, statusnya
   *   mengikuti yang paling informatif (Habis > Nonaktif > Tidak ditemukan).
   */
  function evaluateSkus(items, config) {
    const cfg = normalizeConfig(config);

    const parts = (items || []).map(function (item) {
      const evaluation = evaluateStock(item ? item.raw : null, cfg);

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

  global.BSJNStock = {
    CONFIG_KEY: CONFIG_KEY,
    DEFAULT_QTY: DEFAULT_QTY,
    MAX_QTY: MAX_QTY,
    BRANCH_CATEGORIES: BRANCH_CATEGORIES,
    JAKARTANOTEBOOK_BRANCHES: JAKARTANOTEBOOK_BRANCHES,
    BRANCH_NAMES: BRANCH_NAMES,
    DEFAULT_TARGET_BRANCHES: DEFAULT_TARGET_BRANCHES,
    normalizeSku: normalizeSku,
    normalizeBranchName: normalizeBranchName,
    branchShort: branchShort,
    uniqueSkus: uniqueSkus,
    parseSkuList: parseSkuList,
    parseRemainingCount: parseRemainingCount,
    normalizeConfig: normalizeConfig,
    evaluateStock: evaluateStock,
    evaluateSkus: evaluateSkus,
  };
})(globalThis);
