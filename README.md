# Dropship Kit Extensions

Satu repo untuk kumpulan Chrome extension kecil yang membantu pekerjaan dropship di Shopee, Jakmall, BigSeller, AliExpress, dan link Xiapibuy.

## Struktur Repo

Setiap folder memakai format:

`platform-fungsi-utama`

Tujuannya supaya jelas extension berjalan di mana dan fungsinya apa.

| Folder | Nama Extension | Platform | Fungsi |
| --- | --- | --- | --- |
| `aliexpress-image-saver` | Dropship Kit - AliExpress Image Saver | AliExpress | Preview dan simpan gambar produk. |
| `bigseller-stock-helper` | Dropship Kit - BigSeller Stock Helper | BigSeller | Salin stok tersedia ke input dan checklist produk yang stoknya tersedia. |
| `bigseller-variant-copier` | Dropship Kit - BigSeller Variant Copier | BigSeller | Salin dan tempel data variasi antar platform. |
| `jakmall-sku-copy` | Dropship Kit - Jakmall SKU Copy | Jakmall | Tambah tombol salin semua SKU di popup detail produk Jakmall. |
| `resi-wa` | Dropship Kit - Resi WA | Shopee & BigSeller | Ambil data label PDF dan susun pesan WhatsApp. |
| `shopee-jakmall-sku-extractor` | Dropship Kit - Shopee Jakmall SKU Extractor | Shopee/Jakmall | Ambil SKU dari halaman aktif dan salin sebagai teks atau array. |
| `shopee-variant-copier` | Dropship Kit - Shopee Variant Copier | Shopee Seller | Copy data variasi antar halaman edit produk dengan pencocokan nama. |
| `shopee-variation-editor` | Dropship Kit - Shopee Variation Editor | Shopee Seller | Edit harga, stok, dan SKU variasi dengan filter dan preview. |
| `xiapibuy-shopee-redirect` | Dropship Kit - Xiapibuy Redirect | Xiapibuy/Shopee | Redirect link Xiapibuy ke Shopee. |

## Halaman Target

| Extension | Berjalan di |
| --- | --- |
| `aliexpress-image-saver` | Semua halaman produk AliExpress, URL bisa berbeda tergantung produk. |
| `bigseller-stock-helper` | `https://www.bigseller.com/web/inventory/inout/list/add/page.htm?inoutType=out` |
| `bigseller-variant-copier` | `https://www.bigseller.com/web/listing/shopee/active/edit/*` dan `https://www.bigseller.com/web/listing/tiktok/edit/*` |
| `jakmall-sku-copy` | `https://www.jakmall.com/mitra/purchase-history?tab_detail%5B0%5D=status_need_process&tab=marketplace_order&tab_detail=status_need_process` |
| `resi-wa` | `https://seller.shopee.co.id/awbprint*` dan `https://b1.bigseller.pro/temp/label/*` |
| `shopee-jakmall-sku-extractor` | `https://www.jakmall.com/mitra/store-profiles/manage/sku` dan `https://seller.shopee.co.id/portal/product/list/live/all` |
| `shopee-variant-copier` | Halaman edit produk Shopee: `https://seller.shopee.co.id/portal/product/...` |
| `shopee-variation-editor` | Halaman edit produk Shopee: `https://seller.shopee.co.id/portal/product/...` |
| `xiapibuy-shopee-redirect` | Link `https://id.xiapibuy.com/...` |

## Catatan Repo

- Semua `.git` di folder tool sudah dihapus. Repo cukup dikelola dari root `D:\extensions`.
- Folder `refiner-ex` sudah dihapus karena fiturnya akan digabung ke aplikasi web.
- Folder `icons` sudah dihapus. Chrome akan memakai ikon default extension.
- README tiap folder menjelaskan platform, cara pakai, file penting, dan catatan maintenance.

## Standar Penamaan

Nama extension memakai pola:

`Dropship Kit - [Platform] [Fungsi]`

Contoh:

- `Dropship Kit - Shopee Variation Editor`
- `Dropship Kit - Jakmall SKU Copy`
- `Dropship Kit - BigSeller Stock Helper`
- `Dropship Kit - Resi WA` (multi-platform)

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
