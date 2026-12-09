# Dropship Kit Extensions

Satu repo untuk kumpulan Chrome extension kecil yang membantu pekerjaan dropship di Shopee, Jakmall, JakartaNotebook, BigSeller, AliExpress, dan link Xiapibuy.

## Struktur Repo

Setiap folder memakai format:

`platform-fungsi-utama`

Tujuannya supaya jelas extension berjalan di mana dan fungsinya apa.

| Folder | Nama Extension | short_name | Platform | Fungsi |
| --- | --- | --- | --- | --- |
| `aliexpress-image-saver` | Dropship Kit - AliExpress Image Saver | AE Image | AliExpress | Preview dan simpan gambar produk. |
| `bigseller-image-copy` | Dropship Kit - BigSeller Image Copy | BS Image | BigSeller | Salin link gambar variasi produk. |
| `bigseller-jaknot-stock` | Dropship Kit - BigSeller JakartaNotebook Stock Filler | BS JN Stock | BigSeller & JakartaNotebook | Isi qty stok masuk dari stok cabang JakartaNotebook. |
| `bigseller-price-updater` | Dropship Kit - BigSeller Price Updater | BS Price | BigSeller & JakartaNotebook | Update harga variasi dari harga JakartaNotebook. |
| `bigseller-stock-helper` | Dropship Kit - BigSeller Stock Helper | BS Stock | BigSeller | Salin stok tersedia ke input dan checklist produk. |
| `bigseller-title-editor` | Dropship Kit - BigSeller Title Editor | BS Title | BigSeller | Salin dan terapkan judul produk secara massal. |
| `bigseller-variant-copier` | Dropship Kit - BigSeller Variant Copier | BS Variant | BigSeller | Salin dan tempel data variasi Shopee/TikTok. |
| `jakartanotebook-spec-copy` | Dropship Kit - JakartaNotebook Spec Copy | JN Spec | JakartaNotebook | Salin spesifikasi produk. |
| `jakartanotebook-variant-collector` | Dropship Kit - JakartaNotebook Variant Collector | JN Variant | JakartaNotebook & BigSeller | Kumpulkan data produk lalu tempel ke BigSeller. |
| `jakmall-order-copier` | Dropship Kit - Jakmall Order Copier | JKM Order | Jakmall | Pilih dan salin nomor pesanan marketplace. |
| `jakmall-sku-copy` | Dropship Kit - Jakmall SKU Copy | JKM SKU | Jakmall | Salin semua SKU di popup detail produk. |
| `jakmall-stock-checker` | Dropship Kit - Jakmall Stock Checker | JKM Stock | Jakmall | Cek stok SKU pesanan di JakartaNotebook. |
| `resi-wa` | Dropship Kit - Resi WA | Resi WA | Shopee & BigSeller | Ambil data label PDF dan susun pesan WhatsApp. |
| `shopee-jakmall-sku-extractor` | Dropship Kit - Shopee Jakmall SKU Extractor | SKU Extract | Shopee & Jakmall | Ambil SKU dari halaman aktif sebagai teks atau array. |
| `shopee-variant-copier` | Dropship Kit - Shopee Variant Copier | SP Variant | Shopee Seller | Copy data variasi antar halaman edit produk. |
| `shopee-variation-editor` | Dropship Kit - Shopee Variation Editor | SP Variation | Shopee Seller | Edit harga, stok, dan SKU variasi massal. |
| `xiapibuy-shopee-redirect` | Dropship Kit - Xiapibuy Redirect | X2Shopee | Xiapibuy/Shopee | Redirect link Xiapibuy ke Shopee. |

## Halaman Target

| Extension | Berjalan di |
| --- | --- |
| `aliexpress-image-saver` | Semua halaman AliExpress (`*://*.aliexpress.com/*`); gambar diambil dari `ae-pic-a1.aliexpress-media.com`. |
| `bigseller-image-copy` | `https://www.bigseller.com/web/listing/shopee/active/edit/*` |
| `bigseller-jaknot-stock` | `https://www.bigseller.com/web/inventory/inout/list/add/page.htm?inoutType=in*` |
| `bigseller-price-updater` | `https://www.bigseller.com/web/listing/shopee/active/edit/*`, `.../shopee/edit/*`, `.../tiktok/edit/*` |
| `bigseller-stock-helper` | `https://www.bigseller.com/web/inventory/inout/list/add/page.htm?inoutType=out*` dan `.../inventory/sync/rule/addEditPage.htm*` |
| `bigseller-title-editor` | `https://www.bigseller.com/web/listing/*` |
| `bigseller-variant-copier` | `https://www.bigseller.com/web/listing/shopee/active/edit/*` dan `https://www.bigseller.com/web/listing/tiktok/edit/*` |
| `jakartanotebook-spec-copy` | `https://www.jakartanotebook.com/*` |
| `jakartanotebook-variant-collector` | `https://www.jakartanotebook.com/*` dan halaman listing Shopee BigSeller (`active/edit`, `add.htm`, `edit`). |
| `jakmall-order-copier` | `https://www.jakmall.com/mitra/purchase-history*` (kecuali halaman `payment`). |
| `jakmall-sku-copy` | `https://www.jakmall.com/mitra/purchase-history*` dan `https://jakmall.com/mitra/purchase-history*` |
| `jakmall-stock-checker` | `https://www.jakmall.com/mitra/purchase-history*` dan `https://jakmall.com/mitra/purchase-history*` (kecuali halaman `payment`) |
| `resi-wa` | `https://seller.shopee.co.id/awbprint?*` dan `https://b1.bigseller.pro/*` |
| `shopee-jakmall-sku-extractor` | `https://seller.shopee.co.id/portal/product/list/live/all*` dan `https://www.jakmall.com/mitra/store-profiles/manage/sku*` |
| `shopee-variant-copier` | `https://seller.shopee.co.id/portal/product/*` |
| `shopee-variation-editor` | `https://seller.shopee.co.id/portal/product/*` |
| `xiapibuy-shopee-redirect` | Link `https://id.xiapibuy.com/...` |

## Catatan Repo

- Semua `.git` di folder tool sudah dihapus. Repo cukup dikelola dari root `D:\extensions\dropship-kit-extensions`.
- Folder `refiner-ex` sudah dihapus karena fiturnya akan digabung ke aplikasi web.
- Folder `icons` sudah dihapus. Chrome akan memakai ikon default extension.
- Folder `bigseller-resi-wa` kosong dan sudah digantikan `resi-wa`; aman dihapus.
- README tiap folder menjelaskan platform, cara pakai, file penting, dan catatan maintenance.

## Standar Penamaan

Nama extension memakai pola:

`Dropship Kit - [Platform] [Fungsi]`

Contoh:

- `Dropship Kit - Shopee Variation Editor`
- `Dropship Kit - Jakmall SKU Copy`
- `Dropship Kit - BigSeller Stock Helper`
- `Dropship Kit - Resi WA` (multi-platform)

Aturan tambahan:

- Platform ditulis konsisten: `AliExpress`, `BigSeller`, `JakartaNotebook`, `Jakmall`, `Shopee`, `Xiapibuy`.
- `short_name` maksimal 12 karakter dan diawali kode platform: `AE` (AliExpress), `BS` (BigSeller), `JN` (JakartaNotebook), `JKM` (Jakmall), `SP` (Shopee). Extension lintas platform memakai nama fungsi, misalnya `Resi WA` dan `SKU Extract`.
- `description` berupa satu kalimat perintah dalam bahasa Indonesia, diakhiri titik, maksimal 132 karakter.
- `action.default_title` dan `<title>` di `popup.html` memakai nama extension lengkap.

## Metadata Manifest

Urutan field yang dipakai di semua `manifest.json`:

1. `manifest_version`
2. `name`
3. `short_name`
4. `version`
5. `description`
6. `permissions`
7. `host_permissions`
8. `action`
9. `background`
10. `content_scripts`
11. `web_accessible_resources`
12. `declarative_net_request`

Aturan versi:

- Format `MAJOR.MINOR.PATCH`.
- Perubahan fitur baru menaikkan `MINOR`.
- Perbaikan bug atau perubahan metadata (nama, deskripsi, izin, target URL) menaikkan `PATCH`.

## Panduan Desain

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

## Cara Install Lokal

1. Buka Chrome.
2. Masuk ke `chrome://extensions`.
3. Aktifkan `Developer mode`.
4. Klik `Load unpacked`.
5. Pilih salah satu folder extension.
6. Buka platform terkait dan coba fitur sesuai README masing-masing folder.

## Maintenance

- Setelah mengubah `manifest.json`, reload extension di `chrome://extensions`.
- Setelah mengubah `content.js`, reload extension dan refresh halaman target.
- Hindari selector yang terlalu umum. Tambahkan guard ID agar tombol tidak muncul dobel.
- Jika fitur pindah ke aplikasi web, hapus extension terkait dari repo agar tidak membingungkan.
