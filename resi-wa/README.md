# Dropship Kit - Resi WA

Ambil data resi dari PDF label Shopee & BigSeller, lalu susun pesan WhatsApp siap salin.

## Platform

- Shopee Seller: `https://seller.shopee.co.id/awbprint*`
- BigSeller Label: `https://b1.bigseller.pro/temp/label/*`

## Cara Pakai

1. Buka halaman cetak label Shopee atau label PDF BigSeller.
2. Tunggu label PDF muncul.
3. Klik `Ambil Data PDF` di panel kanan.
4. Cek pesan yang muncul di preview.
5. Klik `Salin Pesan`.

## File Penting

- `content.js`: panel halaman, deteksi platform, pembacaan PDF, preview, dan salin.
- `parser.js`: parsing teks PDF dan format pesan WhatsApp.
- `config.js`: konfigurasi default store dan path worker PDF.
- `libs/pdf.min.js`: library PDF.js.
- `libs/pdf.worker.min.js`: worker PDF.js.

## Catatan

- **Shopee**: Membaca request PDF dari halaman. Jika muncul pesan request belum ketemu, tunggu label selesai dimuat lalu klik lagi.
- **BigSeller**: Membaca PDF langsung dari URL halaman. Pastikan label PDF sudah terbuka.

## Konfigurasi

Sesuaikan `config.js`:

- `defaultStoreName`: nama toko default.
- `defaultPhone`: nomor WhatsApp default.
- `defaultEmail`: email default.
