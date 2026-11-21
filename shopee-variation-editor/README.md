# Dropship Kit - Shopee Variation Editor

Edit harga, stok, dan SKU variasi Shopee dalam jumlah banyak dengan filter dan preview.

## Platform

- Shopee Seller: `seller.shopee.co.id`

## Halaman Target

Tool ini berjalan di halaman edit produk Shopee Seller. Path lengkapnya berbeda-beda tergantung produk, tetapi polanya berada di:

`https://seller.shopee.co.id/portal/product/...`

## Kemampuan

Versi ini sudah support struktur tabel Shopee yang memakai rowspan visual, misalnya:

- Jenis sablon: Logo 10x10cm
- Ukuran: S, M, L, XL, XXL, 3XL
- Harga, Stok, Kode Variasi, GTIN

Parser membaca variasi berdasarkan posisi visual tabel, bukan berdasarkan urutan DOM biasa. Jadi lebih aman untuk variasi 1, 2, atau 3 level.

## Cara Install

1. Extract ZIP.
2. Buka Chrome.
3. Masuk ke `chrome://extensions`.
4. Aktifkan Developer Mode.
5. Klik Load unpacked.
6. Pilih folder hasil extract.
7. Buka halaman edit produk Shopee Seller.
8. Pastikan tabel variasi tampil.
9. Klik extension `Dropship Kit - Shopee Variation Editor`.
10. Klik `Scan Variasi`.

## Cara Pakai

1. Klik `Scan Variasi`.
2. Pilih filter variasi jika ingin mengubah sebagian baris.
3. Isi minimal salah satu field: harga, stok, atau SKU.
4. Klik `Preview`.
5. Jika sudah benar, klik `Apply Update`.

## File Penting

- `manifest.json`: konfigurasi extension dan target halaman Shopee.
- `popup.html`: tampilan popup editor.
- `popup.js`: validasi, preview, dan apply.
- `content.js`: parser tabel variasi dan pengisian input.
- `style.css`: desain popup.

## Catatan

Kalau tidak mencentang filter variasi apa pun, Apply akan mengubah semua baris variasi.
Tetap cek ulang sebelum klik Simpan di Shopee.
