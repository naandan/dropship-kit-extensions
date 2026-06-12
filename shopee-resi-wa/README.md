# Dropship Kit - Shopee Resi WA

Ambil data resi dari PDF label Shopee Seller, lalu susun pesan WhatsApp siap salin.

## Platform

- Shopee Seller: `seller.shopee.co.id/awbprint*`

## Cara Pakai

1. Buka halaman cetak label atau AWB Shopee Seller.
2. Tunggu label PDF muncul.
3. Klik `Ambil Data PDF` di panel kanan.
4. Cek pesan yang muncul di preview.
5. Klik `Salin Pesan`.

## File Penting

- `content.js`: panel halaman, pembacaan PDF, preview, dan salin pesan.
- `parser.js`: parsing teks PDF dan format pesan WhatsApp.
- `config.js`: konfigurasi path worker PDF.
- `libs/pdf.min.js`: library PDF.js.
- `libs/pdf.worker.min.js`: worker PDF.js.

## Catatan

Tool ini membaca request PDF dari halaman. Jika muncul pesan request belum ketemu, tunggu label selesai dimuat lalu klik lagi.
