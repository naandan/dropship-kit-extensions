# AliExpress Image Saver by Dropship Kit

Preview dan simpan gambar produk AliExpress dari halaman produk.

## Platform

- AliExpress: `*.aliexpress.com`

## Halaman Target

Tool ini berjalan di halaman produk AliExpress. URL halaman produk bisa berbeda-beda tergantung produk, jadi manifest dibuat untuk semua halaman AliExpress:

`*://*.aliexpress.com/*`

## Cara Pakai

1. Buka halaman produk AliExpress apa pun.
2. Klik tombol `Images` yang muncul di halaman.
3. Klik gambar yang ingin disimpan.
4. File akan diunduh lewat Chrome downloads.

## File Penting

- `manifest.json`: izin download, offscreen, dan target AliExpress.
- `content.js`: tombol dan panel gambar di halaman produk.
- `background.js`: proses download gambar.
- `offscreen.js`: konversi gambar jika diperlukan.

## Catatan

Selector gambar AliExpress bisa berubah sewaktu-waktu. Jika gambar tidak muncul, cek selector di `content.js`.
