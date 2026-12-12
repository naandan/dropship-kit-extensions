/**
 * Validasi 8 folder extension tanpa build.
 * Jalankan: node scripts/check.mjs
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();

const EXTENSIONS = [
  "shopee-kit",
  "bigseller-listing",
  "bigseller-inventory",
  "jaknot-kit",
  "jakmall-kit",
  "resi-wa",
  "aliexpress-image-saver",
  "xiapibuy-shopee-redirect",
];

const SHARED = [
  ["bigseller-inventory/shared/jaknot-stock.js", "scripts/shared/jaknot-stock.js"],
  ["jakmall-kit/shared/jaknot-stock.js", "scripts/shared/jaknot-stock.js"],
  ["resi-wa/shared/jaknot-stock.js", "scripts/shared/jaknot-stock.js"],
  ["jaknot-kit/shared/price-rule.js", "scripts/shared/price-rule.js"],
];

const UI_FONT_EXTENSIONS = [
  "shopee-kit",
  "bigseller-listing",
  "bigseller-inventory",
  "jaknot-kit",
  "jakmall-kit",
  "aliexpress-image-saver",
];

const errors = [];

function fail(ext, message) {
  errors.push(`${ext}: ${message}`);
}

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

function globToRegExp(pattern) {
  return new RegExp(
    "^" +
      pattern
        .split("*")
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
        .join(".*") +
      "$"
  );
}

function checkPath(ext, dir, path) {
  const full = join(dir, path);
  if (!existsSync(full)) {
    fail(ext, `path tidak ditemukan: ${path}`);
    return false;
  }
  return true;
}

function checkPattern(ext, dir, pattern) {
  const files = listFiles(dir).map((file) =>
    relative(dir, file).replaceAll("\\", "/")
  );
  const matcher = globToRegExp(pattern);
  if (!files.some((file) => matcher.test(file))) {
    fail(ext, `tidak ada file yang cocok: ${pattern}`);
  }
}

function checkHtmlAssets(ext, dir) {
  for (const file of listFiles(dir).filter((name) => name.endsWith(".html"))) {
    const html = readFileSync(file, "utf8");
    const base = relative(dir, file).replaceAll("\\", "/");
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
      .map((match) => match[1])
      .filter(
        (ref) =>
          !/^(https?:|data:|#|mailto:|\/\/)/.test(ref) && !ref.includes("${")
      );

    for (const ref of refs) {
      const clean = ref.split("?")[0].split("#")[0];
      if (!clean) continue;
      const target = join(dir, base, "..", clean);
      if (!existsSync(target)) {
        fail(ext, `${base} merujuk file yang tidak ada: ${ref}`);
      }
    }
  }
}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

for (const ext of EXTENSIONS) {
  const dir = join(root, ext);

  if (!existsSync(dir)) {
    fail(ext, "folder extension tidak ditemukan");
    continue;
  }

  const manifestPath = join(dir, "manifest.json");
  if (!existsSync(manifestPath)) {
    fail(ext, "manifest.json tidak ditemukan");
    continue;
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    fail(ext, "manifest.json bukan JSON valid: " + error.message);
    continue;
  }

  if (manifest.manifest_version !== 3) {
    fail(ext, "manifest_version harus 3");
  }

  if (!manifest.name || manifest.name.length > 45) {
    fail(ext, "name wajib ada dan maksimal 45 karakter");
  } else if (/^Dropship Kit\b/.test(manifest.name)) {
    fail(ext, "nama tidak boleh diawali 'Dropship Kit' (taruh fungsi di depan)");
  }

  if (!manifest.short_name || manifest.short_name.length > 12) {
    fail(ext, "short_name wajib ada dan maksimal 12 karakter");
  }

  if (
    !manifest.description ||
    manifest.description.length > 132 ||
    !manifest.description.endsWith(".")
  ) {
    fail(ext, "description wajib ada, maksimal 132 karakter, dan diakhiri titik");
  }

  if (!/^\d+\.\d+\.\d+$/.test(manifest.version || "")) {
    fail(ext, "version harus format MAJOR.MINOR.PATCH");
  }

  for (const size of ["16", "32", "48", "128"]) {
    if (!manifest.icons || !manifest.icons[size]) {
      fail(ext, `icons.${size} belum diisi`);
    } else {
      checkPath(ext, dir, manifest.icons[size]);
    }
  }

  if (UI_FONT_EXTENSIONS.includes(ext)) {
    for (const weight of [400, 500, 600, 700]) {
      checkPath(ext, dir, `shared/fonts/poppins-${weight}.woff2`);
    }
    checkPath(ext, dir, "shared/poppins-font.css");
    checkPath(ext, dir, "shared/poppins-ui.css");
  }

  if (manifest.action?.default_popup) {
    checkPath(ext, dir, manifest.action.default_popup);
  }

  if (manifest.background?.service_worker) {
    checkPath(ext, dir, manifest.background.service_worker);
  }

  for (const entry of manifest.content_scripts || []) {
    if (!entry.matches || entry.matches.length === 0) {
      fail(ext, "content_scripts tanpa matches");
    }
    for (const file of entry.js || []) checkPath(ext, dir, file);
    for (const file of entry.css || []) checkPath(ext, dir, file);
  }

  // Semua content script fitur wajib sudah dibungkus IIFE permanen.
  for (const file of listFiles(dir)) {
    const name = file.split(/[\\/]/).pop();
    if (name !== "content.js" && !name.endsWith("-content.js")) continue;
    const code = readFileSync(file, "utf8");
    if (!code.includes("Dropship Kit: fitur dibungkus")) {
      fail(
        ext,
        `${relative(dir, file)} belum dibungkus IIFE (jalankan node scripts/wrap-features.mjs)`
      );
    }
  }

  checkHtmlAssets(ext, dir);

  for (const entry of manifest.web_accessible_resources || []) {
    for (const pattern of entry.resources || []) {
      checkPattern(ext, dir, pattern);
    }
  }

  for (const rule of manifest.declarative_net_request?.rule_resources || []) {
    checkPath(ext, dir, rule.path);
  }

  console.log(`OK ${ext} v${manifest.version} — ${manifest.short_name}`);
}

// Salinan shared harus persis sama dengan sumber kanonik.
for (const [target, source] of SHARED) {
  const targetPath = join(root, target);
  const sourcePath = join(root, source);

  if (!existsSync(targetPath)) {
    errors.push(`${target}: salinan shared tidak ditemukan`);
    continue;
  }

  if (sha256(targetPath) !== sha256(sourcePath)) {
    errors.push(
      `${target}: berbeda dari ${source} (jalankan node scripts/sync-shared.mjs)`
    );
  }
}

if (errors.length) {
  console.error("\nDitemukan masalah:");
  for (const error of errors) console.error(" - " + error);
  process.exit(1);
}

console.log(`\nSemua ${EXTENSIONS.length} extension valid dan shared tersinkron.`);
