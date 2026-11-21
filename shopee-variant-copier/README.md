# Dropship Kit - Shopee Variant Copier

Salin data variasi Shopee (SKU, Harga, Stok, Berat, Dimensi) dari satu halaman edit produk, lalu tempel ke halaman edit produk lain yang memiliki nama variasi sama.

## Platform

- Shopee Seller Center: `seller.shopee.co.id`

## Halaman Target

Tool ini berjalan di semua halaman produk Shopee Seller (`/portal/product/*`). Panel `Copier` selalu muncul, tetapi tombol Salin/Tempel hanya bekerja saat tabel variasi ditemukan di halaman:

`https://seller.shopee.co.id/portal/product/*`

## Cara Pakai

1. Buka halaman edit produk Shopee.
2. Klik **Salin Data** untuk menyimpan semua data variasi dari tabel.
3. Buka halaman edit produk lain yang memiliki variasi dengan nama yang sama.
4. Klik **Tempel Data** untuk mengisi SKU, Harga, Stok, Berat, dan Dimensi secara otomatis.
5. Klik **Bersihkan** untuk menghapus data yang tersimpan.

> Pencocokan variasi berdasarkan nama yang sudah dinormalisasi (case insensitive, spasi dan simbol diabaikan).

## File Penting

- `manifest.json`: target halaman edit produk Shopee.
- `content.js`: panel, logika copy/paste, dan observer halaman.

## Catatan

- Data disimpan di `chrome.storage.local` dan bisa dipakai antar tab Shopee.
- Panel selalu muncul di halaman `/portal/product/*`; jika tabel variasi tidak ada, tombol akan melaporkan bahwa data tidak ditemukan.
- Jika tombol tidak muncul, refresh halaman setelah extension di-reload.