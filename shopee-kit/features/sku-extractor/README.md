# Shopee Jakmall SKU Extractor

Ambil SKU dari halaman Shopee atau Jakmall, lalu salin sebagai teks atau JSON array.

## Platform

- Shopee Seller: `seller.shopee.co.id`
- Jakmall Mitra: `www.jakmall.com`

## Halaman Target

Tool ini dipakai untuk menyalin SKU dari halaman daftar SKU, bukan dari popup detail pesanan.

- Jakmall SKU: `https://www.jakmall.com/mitra/store-profiles/manage/sku`
- Shopee produk live: `https://seller.shopee.co.id/portal/product/list/live/all`

## Cara Pakai

1. Buka salah satu halaman target di atas.
2. Klik ikon extension `Shopee Kit by Dropship Kit`, lalu pilih tab `SKU`.
3. Untuk Shopee, ubah tampilan produk ke mode list, bukan grid.
4. Jika SKU variasi belum tampil semua, klik `Buka Semua SKU`.
5. Pilih mode `Teks` atau `Array`.
6. Klik `Salin SKU`.

## File Penting

- `manifest.json`: manifest kit di `shopee-kit` (izin `activeTab`, `scripting`, target halaman Shopee/Jakmall).
- `popup.html`: tampilan popup dan pilihan format.
- `popup.js`: menjalankan content script dan menyalin hasil.
- `content.js`: deteksi platform dan ekstraksi SKU.

## Catatan

Mode `Teks` cocok untuk spreadsheet. Mode `Array` cocok untuk proses lanjutan di script.

Tombol `Buka Semua SKU` hanya untuk halaman Shopee Seller
`https://seller.shopee.co.id/portal/product/list/live/all` dan bekerja pada tampilan produk mode list.
