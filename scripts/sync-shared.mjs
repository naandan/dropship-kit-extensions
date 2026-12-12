/**
 * Menyalin modul shared ke folder extension yang membutuhkannya.
 *
 * Extension tetap mandiri setelah ini: tidak ada build dan tidak ada
 * dependency saat di-load atau di-zip. Script ini hanya alat maintenance
 * supaya salinan shared tidak berbeda versi.
 *
 * node scripts/sync-shared.mjs
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = process.cwd();

const TARGETS = [
  ["scripts/shared/jaknot-stock.js", "bigseller-inventory/shared/jaknot-stock.js"],
  ["scripts/shared/jaknot-stock.js", "jakmall-kit/shared/jaknot-stock.js"],
  ["scripts/shared/jaknot-stock.js", "resi-wa/shared/jaknot-stock.js"],
  ["scripts/shared/price-rule.js", "jaknot-kit/shared/price-rule.js"],
];

for (const [source, target] of TARGETS) {
  const from = join(ROOT, source);
  const to = join(ROOT, target);

  if (!existsSync(from)) {
    console.error("Sumber tidak ditemukan: " + source);
    process.exit(1);
  }

  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  console.log(`${source} -> ${target}`);
}

console.log("Shared tersinkron.");
