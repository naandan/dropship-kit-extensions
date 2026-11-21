EKSTENSI SALIN NOMOR PESANAN - V3

Dokumentasi utama sudah dipindah ke README.md. File ini disimpan sebagai
catatan versi lama.

PENTING:
Ekstensi hanya aktif di halaman:
https://www.jakmall.com/mitra/purchase-history

Nomor pesanan dibaca dari baris channel pada setiap kartu.
Contoh Shopee:
INDOGENZ - 261120S163G3WW

Contoh TikTok:
indogenz tiktok - 587286871601153074

Jadi nomor yang disalin adalah ID pesanan marketplace, bukan nomor resi,
SKU, nomor telepon, atau harga.

CARA PASANG:
1. Ekstrak ZIP ini.
2. Chrome -> chrome://extensions/
3. Aktifkan Developer mode.
4. Klik Load unpacked.
5. Pilih folder hasil ekstrak.
6. Jika ekstensi versi lama sudah terpasang, klik Reload pada kartu
   ekstensinya.
7. Buka halaman Kelola Pesanan Jakmall, lalu refresh halaman.

FITUR:
- Hanya berjalan di halaman /mitra/purchase-history.
- Checkbox menyatu di baris kode pesanan (tidak mengambang).
- Checkbox tidak menimpa bar "proses massal" saat halaman di-scroll.
- Bar aksi menyatu di atas daftar pesanan, bukan toolbar melayang.
- Pilih satu atau beberapa pesanan.
- Pilih Semua / Bersihkan pilihan.
- Salin No. Pesanan dengan pemisah ENTER (newline asli).
- Pilihan tidak hilang saat daftar pesanan di-render ulang.
- Pesanan yang muncul setelah scroll/lazy load ikut terdeteksi.
- Warna, font, dan bentuk tombol mengikuti tampilan Jakmall.

FORMAT SALIN:
Setiap nomor pesanan dipisahkan dengan ENTER nyata (newline), bukan teks
literal \\n.

CATATAN VERSI:
Versi ini TIDAK memakai toolbar melayang. Bar aksi berada di atas daftar
pesanan dan checkbox berada di dalam baris kode setiap kartu.

Jika masih melihat bar/checkbox melayang di bawah layar, berarti halaman
masih menjalankan versi lama:
1. Buka chrome://extensions/ lalu klik Reload pada ekstensi ini.
2. Refresh halaman Jakmall.
3. Pastikan folder ekstensi yang di-load adalah folder hasil update ini,
   bukan salinan folder versi lama.
