# Dropship Kit - Resi WA

Ambil data resi dari PDF label Shopee & BigSeller, susun pesan WhatsApp siap salin, lalu cek stok SKU pesanan di cabang JakartaNotebook.

## Platform

- Shopee Seller: `https://seller.shopee.co.id/awbprint?*`
- BigSeller Label: `https://b1.bigseller.pro/*`
- JakartaNotebook GraphQL: `https://graphql.jakartanotebook.com/*`

## Cara Pakai

1. Buka halaman cetak label Shopee atau label PDF BigSeller.
2. Tunggu label PDF muncul.
3. Klik `Ambil Data PDF` di panel kanan.
4. Cek pesan yang muncul di preview.
5. Klik `Salin Pesan` bila hanya butuh pesan WhatsApp.

## Akurasi Parser

- Parser membaca **posisi kolom PDF**, bukan cuma teks rata. SKU diambil dari kolom `Seller SKU`/`SKU` dan qty dari kolom `Qty`, jadi nama produk tidak lagi terbaca sebagai SKU.
- SKU yang diterima hanya yang panjangnya **7–9 karakter** dan mengandung huruf + angka.
- Alamat penerima diambil dari area `Penerima`/`Kepada`; alamat pengirim yang ada di kolom sebelah tidak ikut masuk.
- Hasil parse divalidasi terhadap `Qty Total`. Kalau jumlah qty tidak cocok atau ada baris qty tanpa SKU, peringatan muncul di bagian **Raw PDF Text**.
- Kalau layout tidak dikenali, parser otomatis memakai parser teks lama sebagai cadangan.
- Tombol **Copy Layout JSON** di bagian Raw PDF Text menyalin data posisi teks PDF untuk debugging kalau ada label yang hasilnya masih salah.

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

## Pengaturan Cabang

Buka `Pengaturan cabang` di panel untuk memilih cabang JakartaNotebook yang dipakai saat cek stok (16 cabang: Gudang Online, Toko Jaknot, Pick N Go). Default semua cabang terpilih. Pilihan disimpan di `chrome.storage.local`, jadi tetap ada setelah refresh.

## File Penting

- `manifest.json`: target Shopee/BigSeller, izin `storage`, host JakartaNotebook, background service worker, dan resource PDF worker.
- `content.js`: panel halaman, deteksi platform, pembacaan PDF beserta layout, preview, salin, tombol Cek Stok, dan pengaturan cabang.
- `parser.js`: parsing teks/layout PDF (kolom SKU, qty, alamat, validasi `Qty Total`) dan format pesan WhatsApp.
- `stock.js`: daftar cabang JakartaNotebook dan logika ketersediaan stok per qty.
- `background.js`: request GraphQL JakartaNotebook (batch, timeout, retry) supaya bebas CORS.
- `config.js`: nilai default awal pengaturan toko dan path worker PDF.
- `fonts/poppins-*.woff2`: font Poppins 400–700 untuk tampilan panel.
- `libs/pdf.min.js`: library PDF.js.
- `libs/pdf.worker.min.js`: worker PDF.js.

## Catatan

- **Shopee**: Membaca request PDF dari halaman. Jika muncul pesan request belum ketemu, tunggu label selesai dimuat lalu klik lagi.
- **BigSeller**: Membaca PDF langsung dari URL halaman. Pastikan label PDF sudah terbuka.
- Hasil cek stok selalu diambil baru saat tombol `Cek Stok` diklik (tanpa cache stok).
- Maksimal 10 SKU per request GraphQL; SKU lebih dari itu otomatis dipecah beberapa request.

## Konfigurasi

Nilai default ada di `config.js`, tapi bisa diedit langsung dari panel **Pengaturan Toko**:

- **Nama Toko** — dipakai kalau nama toko tidak terbaca dari PDF.
- **No. WhatsApp** — selalu dipakai di pesan.
- **Email** — selalu dipakai di pesan.

Perubahan tersimpan otomatis di `chrome.storage.local`, jadi tetap ada setelah refresh dan berlaku untuk pengambilan PDF berikutnya. Kalau preview sudah diedit manual, perubahan pengaturan tidak menimpa preview tersebut.
