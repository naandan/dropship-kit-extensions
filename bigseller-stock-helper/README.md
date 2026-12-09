# Dropship Kit - BigSeller Stock Helper

Bantu pekerjaan stok di BigSeller dengan tombol salin stok tersedia ke input, checklist produk yang stoknya lebih dari 0, dan salin SKU produk sebagai teks per baris.

## Platform

- BigSeller: `www.bigseller.com`

## Halaman Target

Tool ini berjalan di halaman keluar stok dan rule sinkron stok BigSeller:

`https://www.bigseller.com/web/inventory/inout/list/add/page.htm?inoutType=out*`

`https://www.bigseller.com/web/inventory/sync/rule/addEditPage.htm*`

Tombol `Salin` dan `Checklist Stok > 0` hanya muncul di halaman stok keluar
(`inoutType=out`), bukan di halaman stok masuk (`inoutType=in`).

## Cara Pakai

1. Buka halaman target BigSeller di atas.
2. Klik tombol `Salin` di area stok untuk memindahkan stok tersedia ke input.
3. Klik `Checklist Stok > 0` untuk memilih produk yang masih tersedia.
4. Klik `Salin SKU` di dekat area pilih semua untuk menyalin SKU sebagai teks per baris.

## File Penting

- `manifest.json`: target BigSeller.
- `content.js`: tombol copy stok, checklist, dan observer halaman.

## Catatan

Jika tombol tidak muncul, refresh halaman setelah extension di-reload.
