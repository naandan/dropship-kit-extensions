# Dropship Kit Extensions

Kumpulan Chrome extension untuk pekerjaan dropship di Shopee, Jakmall,
JakartaNotebook, BigSeller, AliExpress, dan link Xiapibuy.

Setiap folder extension di root repo **langsung siap di-load**. Tidak ada
langkah build, tidak ada `dist/`, dan tidak ada dependency saat install.

## Struktur Repo

```
shopee-kit/                  extension final, langsung load
bigseller-listing/           extension final, langsung load
bigseller-inventory/         extension final, langsung load
jaknot-kit/                  extension final, langsung load
jakmall-kit/                 extension final, langsung load
resi-wa/                     extension final, langsung load
aliexpress-image-saver/      extension final, langsung load
xiapibuy-shopee-redirect/    extension final, langsung load
room-sync/                   worker KV untuk Room Sync Shopee Kit (opsional)
scripts/                     alat maintenance (tidak dipakai saat load)
  shared/                    sumber kanonik modul stok & harga
  sync-shared.mjs
  wrap-features.mjs
  check.mjs
  test-stock.mjs
  make-icons.ps1
```

Empat extension menyimpan salinan modul shared di dalam foldernya sendiri:

- `bigseller-inventory/shared/jaknot-stock.js`
- `jakmall-kit/shared/jaknot-stock.js`
- `resi-wa/shared/jaknot-stock.js`
- `jaknot-kit/shared/price-rule.js`

Salinan itu ikut ter-zip saat upload, jadi extension tetap mandiri.

## Cara Install

1. Buka `chrome://extensions`.
2. Aktifkan `Developer mode`.
3. Klik `Load unpacked`.
4. Pilih salah satu folder extension di root repo, misalnya
   `D:\extensions\dropship-kit-extensions\bigseller-listing`.
5. Ulangi untuk extension lain yang dibutuhkan.

Kalau sebelumnya sudah pernah load dari folder lama, hapus entry lamanya dulu
supaya panel tidak dobel.

## Daftar Extension

| Folder | Nama | short_name | Platform | Fungsi |
| --- | --- | --- | --- | --- |
| `shopee-kit` | Shopee Kit by Dropship Kit | SP Kit | Shopee Seller | Variasi, bulk edit, SKU extractor. |
| `bigseller-listing` | BigSeller Listing by Dropship Kit | BS Listing | BigSeller | Harga, judul, variasi, link gambar. |
| `bigseller-inventory` | BigSeller Inventory by Dropship Kit | BS Stock | BigSeller | Stok masuk JN dan stok keluar. |
| `jaknot-kit` | JakartaNotebook Kit by Dropship Kit | JN Kit | JakartaNotebook & BigSeller | Spec copy dan variant collector. |
| `jakmall-kit` | Jakmall Kit by Dropship Kit | JKM Kit | Jakmall | Order copier, SKU copy, stock checker. |
| `resi-wa` | Resi WA by Dropship Kit | Resi WA | Shopee & BigSeller | PDF resi, pesan WhatsApp, cek stok. |
| `aliexpress-image-saver` | AliExpress Image Saver by Dropship Kit | AE Image | AliExpress | Preview dan simpan gambar. |
| `xiapibuy-shopee-redirect` | Xiapibuy Redirect by Dropship Kit | X2Shopee | Xiapibuy/Shopee | Redirect link ke Shopee. |

### Isi tiap kit

| Kit | Fitur |
| --- | --- |
| `shopee-kit` | Tab Variasi (variation editor), tab SKU (SKU extractor), panel variant copier + list variasi + Room Sync. |
| `bigseller-listing` | Tab Harga (price updater), tab Judul (title editor), panel variant copier, tombol salin link gambar. |
| `bigseller-inventory` | Isi stok masuk dari JakartaNotebook dan salin stok keluar. |
| `jaknot-kit` | Add to Collector, Copy Spec, dan panel tempel di BigSeller. |
| `jakmall-kit` | Salin pesanan, salin SKU, cek stok dan penanda cabang. |

## Peta Migrasi

| Extension lama | Sekarang |
| --- | --- |
| `shopee-variation-editor` | `shopee-kit` tab Variasi |
| `shopee-variant-copier` | `shopee-kit` panel halaman |
| `shopee-jakmall-sku-extractor` | `shopee-kit` tab SKU |
| `bigseller-price-updater` | `bigseller-listing` tab Harga |
| `bigseller-title-editor` | `bigseller-listing` tab Judul |
| `bigseller-variant-copier` | `bigseller-listing` panel halaman |
| `bigseller-image-copy` | `bigseller-listing` panel halaman |
| `bigseller-jaknot-stock` | `bigseller-inventory` |
| `bigseller-stock-helper` | `bigseller-inventory` |
| `jakartanotebook-variant-collector` | `jaknot-kit` |
| `jakartanotebook-spec-copy` | `jaknot-kit` |
| `jakmall-order-copier` | `jakmall-kit` |
| `jakmall-sku-copy` | `jakmall-kit` |
| `jakmall-stock-checker` | `jakmall-kit` |

> ID extension berubah setelah penggabungan, jadi data di
> `chrome.storage.local` (koleksi produk JN, penanda cabang, pengaturan) tidak
> ikut terbawa. Konfigurasi perlu diisi ulang.

## Modul Shared

| File | Isi |
| --- | --- |
| `scripts/shared/jaknot-stock.js` | 16 cabang JN, normalisasi SKU/cabang/nomor WA, parsing `Sisa N` dan SKU bundle, evaluasi status/qty. Mengekspos `JNStock`. |
| `scripts/shared/price-rule.js` | Aturan harga bertingkat (Kali/Tambah + pembulatan). Mengekspos `JknPriceRule`. |

`bigseller-inventory`, `jakmall-kit`, dan `resi-wa` memakai shim kecil
(`stock.js`) yang memetakan `JNStock` ke nama global lama (`BSJNStock`,
`JKMStock`, `RWStock`). Kode fitur tidak perlu diubah dan daftar cabang hanya
ada di satu sumber.

Kalau mengubah modul shared, jalankan:

```powershell
node scripts/sync-shared.mjs
```

Itu menyalin ulang ke empat extension pemakai. Tidak perlu build untuk load.

Font Poppins tidak lewat script sync: file `.woff2` disalin langsung ke
`<extension>/shared/fonts/` agar tiap extension tetap mandiri. Extension yang
punya UI wajib punya `poppins-font.css`, `poppins-ui.css`, dan 4 file font
tersebut; `check.mjs` akan gagal kalau ada yang hilang.

## Alat Maintenance (opsional)

Node hanya dipakai untuk perawatan, bukan untuk install atau upload.

```powershell
node scripts/sync-shared.mjs     # salin shared ke extension pemakai
node scripts/wrap-features.mjs   # bungkus content script baru dengan IIFE
node scripts/check.mjs           # validasi manifest, path, ikon, hash shared
node scripts/test-stock.mjs      # smoke test stok dan aturan harga
powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1
```

Atau lewat npm:

```powershell
npm run sync
npm run check
npm test
npm run icons
```

## Halaman Target

| Extension | Berjalan di |
| --- | --- |
| `shopee-kit` | `https://seller.shopee.co.id/portal/product/*`, `.../product/list/live/all*`, `https://www.jakmall.com/mitra/store-profiles/manage/sku*` |
| `bigseller-listing` | `https://www.bigseller.com/web/listing/*` |
| `bigseller-inventory` | `https://www.bigseller.com/web/inventory/inout/list/add/page.htm*`, `.../inventory/sync/rule/addEditPage.htm*` |
| `jaknot-kit` | `https://www.jakartanotebook.com/*`, halaman edit/add listing Shopee BigSeller |
| `jakmall-kit` | `https://www.jakmall.com/mitra/purchase-history*`, `https://jakmall.com/mitra/purchase-history*` (kecuali `payment`) |
| `resi-wa` | `https://seller.shopee.co.id/awbprint?*`, `https://b1.bigseller.pro/*` |
| `aliexpress-image-saver` | `*://*.aliexpress.com/*` |
| `xiapibuy-shopee-redirect` | `https://id.xiapibuy.com/*` |

## Standar Penamaan

Nama extension memakai pola:

`[Platform] [Fungsi] by Dropship Kit`

Tujuannya supaya bagian pembeda (platform/fungsi) terbaca lebih dulu di
daftar extension Chrome, sementara nama suite tetap ada di belakang.

Aturan:

- Platform ditulis konsisten: `AliExpress`, `BigSeller`, `JakartaNotebook`,
  `Jakmall`, `Shopee`, `Xiapibuy`.
- `short_name` maksimal 12 karakter dan diawali kode platform: `AE`, `BS`,
  `JN`, `JKM`, `SP`. Extension lintas platform memakai nama fungsi.
- `description` berupa satu kalimat perintah bahasa Indonesia, maksimal 132
  karakter, diakhiri titik.
- `action.default_title` dan `<title>` di `popup.html` memakai nama lengkap.

## Metadata Manifest

Urutan field yang dipakai di semua `manifest.json`:

1. `manifest_version`
2. `name`
3. `short_name`
4. `version`
5. `description`
6. `icons`
7. `permissions`
8. `host_permissions`
9. `action`
10. `background`
11. `content_scripts`
12. `web_accessible_resources`
13. `declarative_net_request`

Aturan versi:

- Format `MAJOR.MINOR.PATCH`.
- Fitur baru menaikkan `MINOR`.
- Perbaikan bug atau perubahan metadata menaikkan `PATCH`.
- Semua kit hasil penggabungan memakai `2.0.x`.

Aturan ikon:

- Setiap extension punya `icons/icon16.png`, `32`, `48`, `128`.
- Ikon memakai warna platform + satu huruf pembeda.
- Regenerate lewat `scripts/make-icons.ps1`.

## Panduan Desain

Font UI: **Poppins** (400/500/600/700), dibundel di `shared/fonts/` tiap
extension yang punya UI. Jangan memakai Google Fonts atau font eksternal.

Gunakan warna platform sebagai aksen:

- Shopee: `#ee4d2d`
- Jakmall: `#f2300c`
- BigSeller: `#4934b2`
- AliExpress: `#ff7a18`
- Utility netral: `#2563eb`

Aturan UI:

- Radius utama 8px.
- Tombol utama memakai warna platform.
- Tombol sekunder memakai abu terang.
- Status ditulis singkat dan menjelaskan hasil aksi.
- Bahasa tombol memakai kata kerja Indonesia: `Salin`, `Kirim`, `Scan`, `Apply`.

## Maintenance

- Content script fitur sudah dibungkus IIFE permanen. Ini penting karena
  beberapa fitur berjalan di halaman yang sama; tanpa wrapper, `const`
  top-level bisa bentrok. Kalau menambah content script baru, jalankan
  `node scripts/wrap-features.mjs`.
- Jangan memakai nama global baru di content script tanpa mengecek fitur lain
  di kit yang sama.
- Hindari selector yang terlalu umum. Tambahkan guard ID agar tombol tidak
  muncul dobel.
- Jalankan `node scripts/check.mjs` sebelum commit.
- Kalau fitur pindah ke aplikasi web, hapus fitur dari kit agar tidak
  membingungkan.

## Kalau Mau Upload ke Chrome Web Store

Tidak ada yang perlu di-build. Zip **isi** folder extension (bukan foldernya),
lalu upload. Pastikan `manifest.json` ada di root zip.

Yang perlu disiapkan per extension: screenshot, deskripsi, ikon store 128px,
dan justifikasi izin. Untuk pemakaian sendiri/tim, `unlisted` atau distribusi
CRX internal biasanya lebih sederhana daripada listing publik, terutama untuk
`resi-wa` yang memakai gateway WhatsApp pribadi.
