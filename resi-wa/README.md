# Resi WA by Dropship Kit

Ambil data resi dari PDF label Shopee & BigSeller, susun pesan WhatsApp siap salin, lalu cek stok SKU pesanan di cabang JakartaNotebook.

## Platform

- Shopee Seller: `https://seller.shopee.co.id/awbprint?*`
- BigSeller Label: `https://b1.bigseller.pro/*`
- JakartaNotebook GraphQL: `https://graphql.jakartanotebook.com/*`
- Gateway WhatsApp (produksi): `https://chatline.aeria.my.id/*`

## Cara Pakai

1. Buka panel `Pengaturan Toko` dan isi **Nama Toko**, **No. WhatsApp**, dan **Email** (semua wajib diisi).
2. Buka halaman cetak label Shopee atau label PDF BigSeller.
3. Tunggu label PDF muncul.
4. Klik `Ambil Data PDF` di panel kanan.
5. Cek pesan yang muncul di preview.
6. Klik `Salin Pesan` bila hanya butuh pesan WhatsApp.

Semua jenis jasa kirim memakai filter SKU **7–9 karakter** alfanumerik. SKU yang semuanya huruf tetap didukung selama ditulis kapital semua (contoh `OMHAMCSV`), supaya kata biasa di nama produk tidak ikut terbaca.

Parser juga mengenali label **J&T Cargo (FastTrack)**: resi 12 digit, kurir `J&T Cargo`, dan SKU diambil dari kolom `Seller SKU` (kandidat paling kanan).

## Cek Stok JakartaNotebook

1. Setelah `Ambil Data PDF`, klik `Cek Stok`.
2. SKU dan qty dibaca dari bagian `SKU Produk :` di kotak preview. Kalau perlu, edit SKU/qty di preview dulu — yang dicek adalah isi preview saat tombol diklik.
3. Panel `Stok JakartaNotebook` langsung menampilkan detail cabang ready per SKU beserta `Tersedia` atau `Sisa N`.
4. Kalau satu resi berisi **lebih dari 1 SKU**, panel hanya menampilkan cabang yang ready untuk **semua** SKU di resi tersebut. Label `Sisa N` memakai sisa terkecil di antara SKU, karena itulah yang membatasi. Kalau ada SKU yang gagal/tidak ditemukan/nonaktif, SKU tersebut ditandai dan tidak ada cabang yang dianggap ready.
5. Klik `×` pada cabang untuk menyembunyikannya dan fokus ke cabang yang mau dipesan. Klik `Tampilkan semua` untuk memunculkan lagi. Pilihan sembunyikan hanya berlaku untuk hasil cek saat itu, bukan mengubah pengaturan cabang.
6. Klik `Salin Hasil` untuk menyalin hasil stok per SKU sebagai teks.

Aturan qty:

- `TERSEDIA` dianggap ready untuk qty berapa pun.
- `TERSISA` hanya ready bila `Sisa N >= qty` pesanan.
- `HABIS` dan `PRE_ORDER` tidak dihitung ready.
- SKU yang sama dijumlahkan qty-nya.
- Resi dengan lebih dari 1 SKU hanya menampilkan cabang yang memenuhi qty semua SKU sekaligus.

## Kirim Pesan WA

Khusus **BigSeller** (URL PDF-nya publik sehingga bisa dilampirkan sebagai media):

1. Isi `Pengaturan Kirim Pesan`: **Base URL Gateway** (contoh `https://chatline.aeria.my.id`), **API Key**, dan **Client ID**. Semua kolom wajib diisi; API key & client ID dipakai global untuk semua cabang.
2. Isi **No. WA** tiap cabang di `Pengaturan cabang` (nomor tujuan yang menerima pesan resi).
3. Setelah `Cek Stok`, pilih cabang yang ready pada dropdown **Kirim ke cabang ready**, lalu klik `Kirim Pesan WA`.
4. Pesan yang dikirim adalah isi kotak preview saat tombol diklik, dan `media_url` memakai URL PDF yang sedang dibuka saat `Ambil Data PDF`.

Nomor otomatis dinormalisasi ke format `62...`. Di Shopee tombol kirim dinonaktifkan karena URL PDF berupa `blob:` lokal yang tidak bisa diakses server gateway.

## Pengaturan Cabang

Buka `Pengaturan cabang` di panel untuk memilih cabang JakartaNotebook yang dipakai saat cek stok (16 cabang: Gudang Online, Toko Jaknot, Pick N Go) sekaligus mengisi **No. WA** tiap cabang untuk kirim pesan. Default semua cabang terpilih. Pilihan dan nomor disimpan di `chrome.storage.local`, jadi tetap ada setelah refresh.

## File Penting

- `manifest.json`: target Shopee/BigSeller, izin `storage`, host JakartaNotebook & gateway WhatsApp, background service worker, dan resource PDF worker.
- `content.js`: panel halaman, deteksi platform, pembacaan PDF, preview, salin, Cek Stok, kirim pesan WA, dan pengaturan toko/cabang/kirim.
- `parser.js`: parsing teks PDF (termasuk multi-SKU, qty, dan label J&T Cargo) dan format pesan WhatsApp.
- `stock.js`: daftar cabang JakartaNotebook, logika ketersediaan stok per qty, dan normalisasi nomor WA.
- `background.js`: request GraphQL JakartaNotebook (batch, timeout, retry) dan pengiriman pesan ke gateway WhatsApp supaya bebas CORS.
- `config.js`: nilai default awal pengaturan toko, kirim pesan, dan path worker PDF.
- `fonts/poppins-*.woff2`: font Poppins 400–700 untuk tampilan panel.
- `libs/pdf.min.js`: library PDF.js.
- `libs/pdf.worker.min.js`: worker PDF.js.

## Catatan

- **Shopee**: Membaca request PDF dari halaman. Jika muncul pesan request belum ketemu, tunggu label selesai dimuat lalu klik lagi.
- **BigSeller**: Membaca PDF langsung dari URL halaman. Pastikan label PDF sudah terbuka.
- Hasil cek stok selalu diambil baru saat tombol `Cek Stok` diklik (tanpa cache stok).
- Maksimal 10 SKU per request GraphQL; SKU lebih dari itu otomatis dipecah beberapa request.

## Konfigurasi

Semua nilai default di `config.js` sengaja **dikosongkan**. Pengaturan wajib diisi dulu lewat panel:

- **Nama Toko** — wajib diisi; dipakai kalau nama toko tidak terbaca dari PDF.
- **No. WhatsApp** — wajib diisi; selalu dipakai di pesan.
- **Email** — wajib diisi; selalu dipakai di pesan.

`Ambil Data PDF` diblokir sampai ketiga kolom **Pengaturan Toko** terisi, dan kolom yang kosong ditandai merah. Perubahan tersimpan otomatis di `chrome.storage.local`, jadi tetap ada setelah refresh dan berlaku untuk pengambilan PDF berikutnya. Kalau preview sudah diedit manual, perubahan pengaturan tidak menimpa preview tersebut.

Pengaturan **Kirim Pesan** (`Base URL Gateway`, `API Key`, `Client ID`) juga wajib diisi sebelum `Kirim Pesan WA` dan tersimpan otomatis di `chrome.storage.local` dengan kunci terpisah. Nomor WA cabang disimpan bersama pilihan cabang.
