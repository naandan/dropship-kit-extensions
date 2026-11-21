# Dropship Kit - BigSeller Title Editor

Salin judul produk dari tabel listing BigSeller, edit sebagai JSON atau satu judul per baris, lalu terapkan kembali secara massal.

## Platform

- BigSeller: `www.bigseller.com`

## Halaman Target

`https://www.bigseller.com/web/listing/*`

## Cara Pakai

1. Buka halaman listing BigSeller yang menampilkan tabel produk.
2. Klik ikon extension.
3. Klik **Salin JSON** untuk mengambil semua judul sesuai urutan tabel.
4. Edit judul di textarea: satu judul per baris atau tempel array JSON.
5. Klik **Terapkan Judul** untuk mengisi judul baru ke tabel.
6. Periksa hasilnya dan simpan perubahan melalui halaman BigSeller.

## File Penting

- `manifest.json`: izin `activeTab`, `clipboardWrite`, `scripting`, dan popup.
- `content.js`: membaca baris tabel dan mengisi textarea judul.
- `popup.html`: tampilan editor.
- `popup.js`: pesan ke content script, validasi, dan status.
- `assets/`: font Poppins untuk popup.

## Catatan

- Urutan judul mengikuti urutan baris yang sedang tampil di tabel.
- Jika jumlah judul lebih banyak daripada baris yang tampil, sisanya dilewati dan dilaporkan di status.
- Perubahan baru tersimpan setelah halaman BigSeller disimpan.
