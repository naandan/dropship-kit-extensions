/**
 * Shim kompatibilitas untuk BigSeller JN Stock Filler.
 * Logika asli ada di `/shared/jaknot-stock.js` (`JNStock`).
 */
(function (global) {
  "use strict";

  var S = global.JNStock;

  global.BSJNStock = {
    CONFIG_KEY: "bsjnStock.config.v1",
    DEFAULT_QTY: S.DEFAULT_QTY,
    MAX_QTY: S.MAX_QTY,
    BRANCH_CATEGORIES: S.BRANCH_CATEGORIES,
    JAKARTANOTEBOOK_BRANCHES: S.JAKARTANOTEBOOK_BRANCHES,
    BRANCH_NAMES: S.BRANCH_NAMES,
    DEFAULT_TARGET_BRANCHES: S.DEFAULT_TARGET_BRANCHES,
    normalizeSku: S.normalizeSku,
    normalizeBranchName: S.normalizeBranchName,
    branchShort: S.branchShort,
    uniqueSkus: S.uniqueSkus,
    parseSkuList: S.parseSkuList,
    parseRemainingCount: S.parseRemainingCount,
    normalizeConfig: S.normalizeBsjnConfig,
    evaluateStock: S.evaluateBsjnStock,
    evaluateSkus: S.evaluateBsjnSkus,
  };
})(globalThis);
