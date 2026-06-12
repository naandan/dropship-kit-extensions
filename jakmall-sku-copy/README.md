# Dropship Kit - Jakmall SKU Copy

Tambahkan tombol `Salin Semua SKU` di popup detail produk Jakmall.

## Platform

- Jakmall: `jakmall.com`

## Halaman Target

Tool ini dipakai di halaman purchase history Jakmall, terutama tab pesanan yang perlu diproses:

`https://www.jakmall.com/mitra/purchase-history?tab_detail%5B0%5D=status_need_process&tab=marketplace_order&tab_detail=status_need_process`

Berbeda dengan `Shopee Jakmall SKU Extractor`, tool ini menambah tombol langsung di popup/detail pesanan Jakmall.

## Cara Pakai

1. Buka halaman target Jakmall di atas.
2. Buka popup/detail pesanan yang menampilkan SKU.
3. Klik `Salin Semua SKU`.
4. SKU akan tersalin ke clipboard, satu SKU per baris.

## File Penting

- `manifest.json`: target halaman Jakmall dan izin clipboard.
- `content.js`: membaca SKU dari modal dan menambah tombol salin.

## Catatan

Tool ini cocok untuk alur kerja cepat di popup Jakmall. Jika butuh format array atau dukungan Shopee, gunakan `Dropship Kit - SKU Extractor`.
