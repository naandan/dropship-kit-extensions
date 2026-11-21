# Dropship Kit - Jakmall Order Copier

Pilih nomor pesanan Shopee/TikTok di halaman Kelola Pesanan Jakmall, lalu salin semuanya sebagai daftar dengan pemisah baris baru.

## Platform

- Jakmall Mitra: `www.jakmall.com`

## Halaman Target

`https://www.jakmall.com/mitra/purchase-history*`

Halaman `https://www.jakmall.com/mitra/purchase-history/payment*` dikecualikan.

## Cara Pakai

1. Buka halaman Kelola Pesanan Jakmall.
2. Centang pesanan yang ingin disalin, atau klik **Pilih Semua**.
3. Klik **Salin No. Pesanan**.
4. Tempel hasilnya di aplikasi atau dokumen tujuan.

## Format Output

Setiap nomor pesanan dipisahkan dengan ENTER asli (newline), bukan teks literal `\n`.

Nomor diambil dari baris channel pada kartu pesanan, misalnya:

- Shopee: `INDOGENZ - 261120S163G3WW`
- TikTok: `indogenz tiktok - 587286871601153074`

## File Penting

- `manifest.json`: izin clipboard dan target halaman.
- `content.js`: checkbox, bar aksi, pemilihan, dan penyalinan nomor pesanan.
- `style.css`: tampilan bar aksi dan checkbox.
- `page.html`: salinan halaman target untuk pengembangan, tidak dimuat extension.
- `README.txt`: catatan versi lama.

## Catatan

- Pilihan disimpan di memori halaman sehingga tidak hilang saat daftar pesanan di-render ulang atau lazy load.
- Bar aksi menyatu di atas daftar pesanan, bukan toolbar melayang.
- Jika masih melihat toolbar versi lama, reload extension lalu refresh halaman Jakmall.
