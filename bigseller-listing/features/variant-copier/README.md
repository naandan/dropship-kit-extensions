# BigSeller Variant Copier

Salin data variasi (SKU, Harga, Stok, Berat) dari tabel Shopee atau TikTok di BigSeller, lalu tempel ke halaman lain yang memiliki nama variasi sama.

## Platform

- BigSeller: `www.bigseller.com`

## Halaman Target

Tool ini berjalan di halaman edit listing BigSeller:

`https://www.bigseller.com/web/listing/shopee/active/edit/*`

`https://www.bigseller.com/web/listing/tiktok/edit/*`

## Cara Pakai

1. Buka halaman edit listing Shopee atau TikTok di BigSeller.
2. Klik **Salin Data** untuk menyimpan semua data variasi dari tabel.
3. Buka halaman listing lain (Shopee/TikTok) yang memiliki variasi dengan nama yang sama.
4. Klik **Tempel Data** untuk mengisi SKU, Harga, Stok, dan Berat secara otomatis.
5. Klik **Bersihkan** untuk menghapus data yang tersimpan.

> Pencocokan variasi berdasarkan nama yang sudah dinormalisasi (case insensitive, spasi dan simbol diabaikan).

> Berat dikonversi otomatis: Shopee (gram) → TikTok (kg) dibagi 1000, TikTok (kg) → Shopee (gram) dikali 1000.

## File Penting

- `manifest.json`: target BigSeller halaman edit listing.
- `content.js`: panel, logika copy/paste, dan observer halaman.

## Catatan

- Data disimpan di `chrome.storage.local` dan bisa dipakai antar tab BigSeller.
- Jika tombol tidak muncul, refresh halaman setelah extension di-reload.
- Extension hanya berjalan di halaman edit listing, bukan di halaman daftar produk.
