# Dropship Kit - BigSeller Stock Helper

Bantu pekerjaan stok di BigSeller dengan tombol salin stok tersedia ke input dan checklist produk yang stoknya lebih dari 0.

## Platform

- BigSeller: `www.bigseller.com`

## Halaman Target

Tool ini berjalan di halaman keluar stok BigSeller:

`https://www.bigseller.com/web/inventory/inout/list/add/page.htm?inoutType=out`

## Cara Pakai

1. Buka halaman target BigSeller di atas.
2. Klik tombol `Salin` di area stok untuk memindahkan stok tersedia ke input.
3. Klik `Checklist Stok > 0` untuk memilih produk yang masih tersedia.

## File Penting

- `manifest.json`: target BigSeller.
- `content.js`: tombol copy stok, checklist, dan observer halaman.

## Catatan

Jika tombol tidak muncul, refresh halaman setelah extension di-reload.
