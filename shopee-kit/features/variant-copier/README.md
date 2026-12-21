# Shopee Variant Copier

Salin data variasi Shopee (SKU, Harga, Stok, Berat, Dimensi) dan list opsi variasi (khusus 1 grup variasi pertama) dari satu halaman edit produk, lalu tempel ke halaman edit produk lain.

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
5. Untuk variasi baru, klik **Salin List Variasi** di produk sumber, lalu **Tempel List Variasi** di produk target (hanya memakai grup variasi pertama, opsi baru dimasukkan ke baris `Masukkan` paling bawah lalu dipindah otomatis oleh Shopee).
6. Klik **Bersihkan** untuk menghapus data variasi dan list variasi yang tersimpan di profil tersebut.

> Pencocokan variasi berdasarkan nama yang sudah dinormalisasi (case insensitive, spasi dan simbol diabaikan). Tempel List Variasi melewati opsi yang sudah ada dan menambahkan opsi yang belum ada satu per satu.

## Room Sync Antar Akun/Profil Chrome

Data `chrome.storage.local` terpisah per profil Chrome, jadi untuk pindah antar akun Shopee (yang login di profil berbeda) gunakan **Room Sync**:

1. Deploy worker di folder `room-sync/` (lihat `room-sync/README.md`).
2. Di profil sumber, isi **URL worker** di panel Copier lalu klik **Kirim ke Room** (kode room otomatis dibuat kalau masih kosong).
3. Salin kode room, lalu di profil tujuan tempel kode tersebut dan klik **Ambil dari Room**.
4. Klik **Tempel Data** atau **Tempel List Variasi** seperti biasa.

Room menyimpan snapshot terakhir `data` dan `list`. Kode room adalah kunci akses (tanpa auth) dan room kedaluwarsa otomatis jika tidak dipakai; setiap Kirim/Ambil memperpanjang TTL.

## File Penting

- `manifest.json`: target halaman edit produk Shopee, service worker, dan host permission worker room sync.
- `content.js`: panel, logika copy/paste data & list variasi, room sync, dan observer halaman.
- `background.js`: request room sync ke worker (bebas CORS halaman Shopee).

## Catatan

- Data lokal disimpan di `chrome.storage.local` dan bisa dipakai antar tab Shopee di profil yang sama.
- Panel selalu muncul di halaman `/portal/product/*`; jika tabel variasi tidak ada, tombol akan melaporkan bahwa data tidak ditemukan.
- Kalau memakai domain worker sendiri (bukan `*.workers.dev`), tambahkan host tersebut ke `host_permissions` di `manifest.json`.
- Jika tombol tidak muncul, refresh halaman setelah extension di-reload.