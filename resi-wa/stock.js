/**
 * Shim kompatibilitas untuk Resi WA.
 * Logika asli ada di `/shared/jaknot-stock.js` (`JNStock`).
 */
(function (global) {
  "use strict";

  var S = global.JNStock;

  global.RWStock = {
    BRANCH_CATEGORIES: S.BRANCH_CATEGORIES,
    JAKARTANOTEBOOK_BRANCHES: S.JAKARTANOTEBOOK_BRANCHES,
    BRANCH_NAMES: S.BRANCH_NAMES,
    normalizeSku: S.normalizeSku,
    normalizeBranchName: S.normalizeBranchName,
    uniqueSkus: S.uniqueSkus,
    branchShort: S.branchShort,
    parseRemainingCount: S.parseRemainingCount,
    isBranchAvailable: S.isBranchAvailable,
    branchLabel: S.branchLabel,
    branchRank: S.branchRank,
    dedupeBranches: S.dedupeBranches,
    normalizeBranchConfig: S.normalizeBranchPhoneConfig,
    normalizePhone: S.normalizePhone,
  };
})(globalThis);
