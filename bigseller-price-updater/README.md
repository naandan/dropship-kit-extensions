# Dropship Kit - BigSeller Price Updater

Update harga variasi di halaman edit listing BigSeller berdasarkan harga produk dari JakartaNotebook.

## Platform

- BigSeller: `www.bigseller.com`
- JakartaNotebook (GraphQL): `graphql.jakartanotebook.com`

## Halaman Target

- `https://www.bigseller.com/web/listing/shopee/active/edit/*`
- `https://www.bigseller.com/web/listing/shopee/edit/*`
- `https://www.bigseller.com/web/listing/tiktok/edit/*`

## Cara Pakai

1. Buka halaman edit listing BigSeller yang memiliki tabel variasi.
2. Klik ikon extension, lalu klik **Scan SKU**.
3. Klik **Ambil Harga** untuk mengambil harga dari JakartaNotebook.
4. Periksa tabel hasil: SKU, varian, harga sebelum, harga sesudah, dan status.
5. Klik **Apply ke Tabel** untuk mengisi harga baru.
6. Simpan perubahan melalui halaman BigSeller.

Pengaturan di popup:

- `Request Timeout` dan `Batch Size` untuk pengambilan harga.
- `Price Rules` untuk mengatur rentang harga, operasi Kali/Tambah, dan pembulatan. Harga memakai lokasi Jakarta Barat.

## File Penting

- `manifest.json`: izin, target halaman, dan popup.
- `background.js`: request GraphQL JakartaNotebook, kalkulasi harga, dan penyimpanan pengaturan.
- `content.js`: membaca SKU dan mengisi harga di tabel variasi BigSeller.
- `popup.html` dan `popup.js`: alur Scan, Ambil Harga, dan Apply.
- `sku-parser.js`: parsing SKU dari tabel.
- `style.css`: desain popup.

## Catatan

- Perubahan harga baru tersimpan setelah halaman BigSeller disimpan.
- Aturan harga dan pengaturan lain disimpan di `chrome.storage.local`.
- Jika tabel tidak terdeteksi, pastikan halaman edit variasi sudah terbuka penuh lalu refresh.
