/**
 * Membungkus content script fitur dengan IIFE supaya variabel top-level
 * tidak bentrok saat beberapa fitur berjalan di halaman yang sama.
 *
 * Ini bukan langkah build: file extension sudah final setelah script ini
 * dijalankan. Jalankan hanya kalau menambah content script baru.
 *
 * node scripts/wrap-features.mjs
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MARKER =
  "/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */";

const FILES = [
  "shopee-kit/features/variant-copier/content.js",
  "shopee-kit/features/variation-editor/content.js",
  "shopee-kit/features/sku-extractor/content.js",
  "bigseller-listing/features/price-updater/content.js",
  "bigseller-listing/features/variant-copier/content.js",
  "bigseller-listing/features/image-copy/content.js",
  "bigseller-listing/features/title-editor/content.js",
  "bigseller-inventory/features/jaknot-stock/content.js",
  "bigseller-inventory/features/stock-helper/content.js",
  "jaknot-kit/features/collector/jaknot-content.js",
  "jaknot-kit/features/collector/bigseller-content.js",
  "jaknot-kit/features/spec-copy/content.js",
  "jakmall-kit/features/order-copier/content.js",
  "jakmall-kit/features/sku-copy/content.js",
  "jakmall-kit/features/stock-checker/content.js",
  "resi-wa/content.js",
  "aliexpress-image-saver/content.js",
];

const root = process.cwd();
let wrapped = 0;
let skipped = 0;

for (const relative of FILES) {
  const file = join(root, relative);
  if (!existsSync(file)) {
    console.error("Tidak ditemukan: " + relative);
    process.exitCode = 1;
    continue;
  }

  const code = readFileSync(file, "utf8");
  if (code.includes(MARKER)) {
    skipped++;
    continue;
  }

  writeFileSync(
    file,
    MARKER + "\n(function () {\n" + code + "\n})();\n",
    "utf8"
  );
  wrapped++;
}

console.log(`Selesai: ${wrapped} dibungkus, ${skipped} sudah dibungkus.`);
