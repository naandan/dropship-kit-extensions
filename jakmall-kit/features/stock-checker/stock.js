/**
 * Shim kompatibilitas untuk Jakmall Stock Checker.
 * Logika asli ada di `/shared/jaknot-stock.js` (`JNStock`).
 */
(function (global) {
  "use strict";

  var S = global.JNStock;

  global.JKMStock = {
    CACHE_KEY: "jkmStock.cache.v1",
    CONFIG_KEY: "jkmStock.config.v1",
    PICKS_KEY: "jkmStock.picks.v1",
    CACHE_TTL_MS: 30 * 60 * 1000,
    CACHE_MAX_AGE_MS: 7 * 24 * 60 * 60 * 1000,
    BRANCH_CATEGORIES: S.BRANCH_CATEGORIES,
    JAKARTANOTEBOOK_BRANCHES: S.JAKARTANOTEBOOK_BRANCHES,
    BRANCH_NAMES: S.BRANCH_NAMES,
    BRANCH_SHORT_MAP: S.BRANCH_SHORT_MAP,
    DEFAULT_TARGET_BRANCHES: S.DEFAULT_TARGET_BRANCHES,
    THRESHOLD_VALUES: S.THRESHOLD_VALUES,
    THRESHOLD_OPTIONS: S.THRESHOLD_OPTIONS,
    normalizeSku: S.normalizeSku,
    normalizeBranchName: S.normalizeBranchName,
    branchShort: S.branchShort,
    uniqueSkus: S.uniqueSkus,
    parseRemainingCount: S.parseRemainingCount,
    isBranchAvailable: S.isBranchAvailableByThreshold,
    branchLabel: S.branchLabel,
    branchRank: S.branchRankByThreshold,
    dedupeBranches: S.dedupeBranchesByThreshold,
    normalizeConfig: S.normalizeJkmConfig,
    evaluateStatus: S.evaluateStatus,
    statusLabel: S.statusLabel,
    formatAge: S.formatAge,
  };
})(globalThis);
