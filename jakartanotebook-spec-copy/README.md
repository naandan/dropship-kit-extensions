# Dropship Kit - JakartaNotebook Spec Copy

Tambahkan tombol `Salin` di bagian spesifikasi produk JakartaNotebook.

## Platform

- JakartaNotebook: `www.jakartanotebook.com`

## Halaman Target

Tool ini bekerja di halaman detail produk (`/p/*`). Manifest berjalan di seluruh `https://www.jakartanotebook.com/*`, tetapi tombol hanya muncul saat tabel spesifikasi ditemukan:

`https://www.jakartanotebook.com/p/*`

## Cara Pakai

1. Buka halaman produk JakartaNotebook.
2. Gulir ke bagian `Spesifikasi`.
3. Klik `Salin`.
4. Spesifikasi akan tersalin ke clipboard dengan format:

```
Berat: 250 g
Dimensi:
- 10 x 5 x 2 cm
Warna: Hitam
```

## File Penting

- `manifest.json`: target halaman JakartaNotebook dan izin clipboard.
- `content.js`: mencari tabel spesifikasi dan menambah tombol salin.

## Format Output

Setiap baris tabel menjadi `Label: Value`. Jika value multi-baris, baris kedua dan seterusnya menggunakan prefix `-`. Baris dengan label `Lain-lain` digabung langsung tanpa label.
