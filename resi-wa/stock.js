/**
 * Logika stok JakartaNotebook untuk Resi WA.
 *
 * Dipakai bersama oleh background.js (request GraphQL) dan content.js
 * (cek qty per cabang dan tampilan hasil). Di-port dari ekstensi
 * jakmall-stock-checker.
 */
(function (global) {
  "use strict";

  const BRANCH_CATEGORIES = [
    { key: "warehouse", label: "Gudang Online" },
    { key: "store", label: "Toko Jaknot" },
    { key: "pickup", label: "Pick N Go" }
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
    { name: "Jaknot Medan", short: "MDN", category: "store" }
  ];

  const BRANCH_NAMES = JAKARTANOTEBOOK_BRANCHES.map(function (branch) {
    return branch.name;
  });

  const BRANCH_SHORT_MAP = new Map(
    JAKARTANOTEBOOK_BRANCHES.map(function (branch) {
      return [normalizeBranchName(branch.name), branch.short];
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

  function branchShort(name) {
    return (
      BRANCH_SHORT_MAP.get(normalizeBranchName(name)) ||
      normalizeSku(name)
    );
  }

  function parseRemainingCount(text) {
    const match = String(text == null ? "" : text).match(/Sisa\s+(\d+)/i);
    return match ? parseInt(match[1], 10) : -1;
  }

  /**
   * Cabang dianggap ready bila bisa memenuhi qty pesanan.
   * - TERSEDIA selalu ready (jumlah sisa tidak ditampilkan).
   * - TERSISA hanya ready bila "Sisa N" >= qty.
   * - HABIS dan PRE_ORDER tidak ready.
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

  function branchLabel(branch) {
    if (!branch) return "\u2014";

    const type = String(branch.type || "").toUpperCase();
    if (type === "TERSEDIA") return "Tersedia";
    if (type === "TERSISA") return branch.text || "Sisa terbatas";
    if (type === "HABIS") return branch.text || "Habis";
    if (type === "PRE_ORDER") return "Pre-order";

    return branch.text || branch.type || "\u2014";
  }

  function branchRank(branch, minQty) {
    if (isBranchAvailable(branch, minQty)) {
      return 1000 + Math.max(0, parseRemainingCount(branch.text));
    }

    const type = String(branch.type || "").toUpperCase();
    if (type === "TERSISA") return 500 + Math.max(0, parseRemainingCount(branch.text));
    if (type === "PRE_ORDER") return 300;
    if (type === "HABIS") return 200;

    return 100;
  }

  /**
   * Beberapa varian bisa muncul dengan nama cabang yang sama. Simpan satu
   * entri per cabang, ambil yang paling bagus.
   */
  function dedupeBranches(branches, minQty) {
    const map = new Map();

    for (const branch of branches || []) {
      if (!branch || !branch.name) continue;

      const key = normalizeBranchName(branch.name);
      const existing = map.get(key);

      if (
        !existing ||
        branchRank(branch, minQty) > branchRank(existing, minQty)
      ) {
        map.set(key, branch);
      }
    }

    return Array.from(map.values());
  }

  /**
   * Pilihan cabang dari pengaturan. Default semua cabang.
   * Nomor WA per cabang disimpan terpisah (phones), hanya untuk cabang valid.
   */
  function normalizeBranchConfig(value) {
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
      branches: branches.length ? branches : BRANCH_NAMES.slice(),
      phones: phones
    };
  }

  /**
   * Normalisasi nomor WA ke format 62... supaya konsisten dengan gateway.
   */
  function normalizePhone(value) {
    const digits = String(value == null ? "" : value).replace(/\D+/g, "");

    if (!digits) return "";
    if (digits.slice(0, 2) === "62") return digits;
    if (digits.charAt(0) === "0") return "62" + digits.slice(1);
    if (digits.charAt(0) === "8") return "62" + digits;

    return digits;
  }

  global.RWStock = {
    BRANCH_CATEGORIES: BRANCH_CATEGORIES,
    JAKARTANOTEBOOK_BRANCHES: JAKARTANOTEBOOK_BRANCHES,
    BRANCH_NAMES: BRANCH_NAMES,
    normalizeSku: normalizeSku,
    normalizeBranchName: normalizeBranchName,
    uniqueSkus: uniqueSkus,
    branchShort: branchShort,
    parseRemainingCount: parseRemainingCount,
    isBranchAvailable: isBranchAvailable,
    branchLabel: branchLabel,
    branchRank: branchRank,
    dedupeBranches: dedupeBranches,
    normalizeBranchConfig: normalizeBranchConfig,
    normalizePhone: normalizePhone
  };
})(globalThis);
