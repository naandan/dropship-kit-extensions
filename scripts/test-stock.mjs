/**
 * Smoke test logika stok bersama (shared/jaknot-stock.js) + shim tiap kit.
 * Jalankan setelah build: node scripts/test-stock.mjs
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const root = process.cwd();
const context = { console };
context.globalThis = context;
context.window = context;
vm.createContext(context);

function load(relativePath) {
  vm.runInContext(readFileSync(join(root, relativePath), "utf8"), context, {
    filename: relativePath,
  });
}

load("scripts/shared/jaknot-stock.js");
load("scripts/shared/price-rule.js");
load("jakmall-kit/features/stock-checker/stock.js");
load("bigseller-inventory/features/jaknot-stock/stock.js");
load("resi-wa/stock.js");

const JN = context.JNStock;
const JKM = context.JKMStock;
const BSJN = context.BSJNStock;
const RW = context.RWStock;
const PRICE = context.JknPriceRule;

const failures = [];

function check(name, actual, expected) {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  if (!same) {
    failures.push(`${name}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
}

check("jumlah cabang", JN.BRANCH_NAMES.length, 16);
check("normalizeSku", JN.normalizeSku("  abc-1 "), "ABC-1");
check("parseSkuList bundle", JN.parseSkuList("2-7RHXI7BK/7CHTADBL"), [
  "7RHXI7BK",
  "7CHTADBL",
]);
check("parseSkuList qty pendek tetap", JN.parseSkuList("2-ABC"), ["2-ABC"]);
check("parseRemainingCount", JN.parseRemainingCount("Sisa 9"), 9);

check("JKM default config", JKM.normalizeConfig({}), {
  branches: JN.DEFAULT_TARGET_BRANCHES,
  threshold: -1,
});

const limitedRaw = {
  matched: true,
  isActive: true,
  branches: [
    {
      name: "Gudang Online Jakarta Barat",
      type: "TERSISA",
      text: "Sisa 9",
    },
  ],
};

check("JKM threshold -1 -> habis", JKM.evaluateStatus(limitedRaw, {}).status, "OUT_OF_STOCK");
check(
  "JKM threshold 5 -> tersedia",
  JKM.evaluateStatus(limitedRaw, { threshold: 5 }).status,
  "AVAILABLE"
);

const availableRaw = {
  matched: true,
  isActive: true,
  branches: [
    { name: "Gudang Online Jakarta Barat", type: "TERSEDIA", text: "Tersedia" },
  ],
};

check("BSJN TERSEDIA -> qty 299", BSJN.evaluateStock(availableRaw, {}).qty, 299);
check("BSJN TERSEDIA status", BSJN.evaluateStock(availableRaw, {}).status, "AVAILABLE");
check("BSJN TERSISA -> sisa", BSJN.evaluateStock(limitedRaw, {}).qty, 9);
check(
  "BSJN TERSISA status",
  BSJN.evaluateStock(limitedRaw, {}).status,
  "LIMITED"
);
check(
  "BSJN bundle pilih TERSEDIA",
  BSJN.evaluateSkus(
    [
      { sku: "A", raw: limitedRaw },
      { sku: "B", raw: availableRaw },
    ],
    {}
  ).qty,
  299
);
check(
  "BSJN bundle ready count",
  BSJN.evaluateSkus(
    [
      { sku: "A", raw: limitedRaw },
      { sku: "B", raw: availableRaw },
    ],
    {}
  ).readyCount,
  2
);

check("RW default semua cabang", RW.normalizeBranchConfig({}).branches.length, 16);
check("RW normalizePhone 08", RW.normalizePhone("0812-3456"), "628123456");
check("RW TERSISA cukup", RW.isBranchAvailable(limitedRaw.branches[0], 5), true);
check("RW TERSISA kurang", RW.isBranchAvailable(limitedRaw.branches[0], 10), false);
check(
  "RW normalizeBranchConfig phones",
  RW.normalizeBranchConfig({ phones: { "Jaknot Benhil": "0812" } }).phones,
  { "Jaknot Benhil": "0812" }
);

check("harga 8.000", PRICE.calculate(8000), 24999);
check("harga 115.900", PRICE.calculate(115900), 234999);
check("harga 600.000", PRICE.calculate(600000), 1099999);
check("harga 0", PRICE.calculate(0), 0);

if (failures.length) {
  console.error("Gagal:\n\n" + failures.join("\n\n"));
  process.exit(1);
}

console.log("Semua smoke test stok lolos.");
