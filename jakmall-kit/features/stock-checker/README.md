# Jakmall Stock Checker

Cek stok SKU pesanan di halaman Kelola Pesanan Jakmall langsung dari JakartaNotebook, lalu **tandai cabang mana yang akan Anda order manual** untuk tiap produk. Badge cabang tampil di bawah produk, disimpan per SKU, dan tetap ada setelah refresh.

## Platform

- Jakmall Mitra: `www.jakmall.com`
- JakartaNotebook (GraphQL): `graphql.jakartanotebook.com`

## Halaman Target

`https://www.jakmall.com/mitra/purchase-history*` dan `https://jakmall.com/mitra/purchase-history*`

Halaman `https://www.jakmall.com/mitra/purchase-history/payment*` dikecualikan.

## Cara Pakai

1. Buka halaman Kelola Pesanan Jakmall.
2. Klik **Cek Stok** pada card pesanan, atau **Cek Semua** di atas daftar.
3. Di bawah tiap produk muncul tombol **+ Pilih cabang**. Klik, lalu pilih cabang JakartaNotebook dari daftar (16 cabang, dikelompokkan Gudang/Toko/Pick N Go). Badge cabang terpilih langsung tampil di bawah produk.
4. Klik badge untuk mengganti cabang, atau tombol **×** untuk menghapus penanda.
5. Cabang yang stoknya habis tetap bisa dipilih (penanda manual) dan diberi tanda merah.
6. SKU yang belum atau gagal diambil datanya tetap bisa ditandai: daftar cabang muncul dengan nilai `—`.
7. Kalau aplikasi menyembunyikan sebagian produk (hanya 1 yang tampil), SKU lain muncul di panel **SKU lain di pesanan ini** di bawah card, lengkap dengan badge cabang dan tombol **Cek** per SKU.
8. Kalau SKU sama sekali tidak terdeteksi, card menampilkan **Penanda cabang** khusus pesanan itu.
9. Klik **Cek Ulang** (di card atau di popover) untuk memaksa ambil data baru dari JakartaNotebook.

## Format SKU

Parser menerima format yang tampil di card, termasuk qty dan bundle:

| Tampilan di card | SKU yang dicek |
| --- | --- |
| `7CTP1MWH` | `7CTP1MWH` |
| `SKU: 7CTP1MWH` | `7CTP1MWH` |
| `5-7CTP1MWH` | `7CTP1MWH` (angka depan = qty) |
| `2-7RHXI7BK/7RHX3GBK` | `7RHXI7BK` dan `7RHX3GBK` (bundle) |
| `7CTP1MWH x5` | `7CTP1MWH` |

Bundle dianggap **Tersedia** hanya bila semua SKU di dalamnya tersedia. Badge bundle hanya menampilkan cabang yang ready untuk **semua** SKU (irisan) beserta sisa terkecilnya. Jika tiap SKU hanya ready di cabang berbeda, badge menampilkan `Tersedia` dan popover menunjukkan detail per SKU.

## Kode Cabang

| Kode | Cabang |
| --- | --- |
| `GDO` | Gudang Online Jakarta Barat |
| `JKTB` | Jaknot Central Park Mall |
| `JKTP` | Jaknot Benhil |
| `JKS` | Pick N Go Fatmawati Jaksel |
| `JKTU` | Jaknot Kelapa Gading |
| `TNG` | Jaknot Tangerang |
| `BKS` | Pick N Go Galaxy Bekasi |
| `DPK` | Pick N Go Grand Depok City |
| `CKP` | Jaknot Cikupa |
| `BDG` | Jaknot Bandung |
| `SMG` | Jaknot Semarang |
| `YOG` | Jaknot Yogyakarta |
| `SBYB` | Jaknot Surabaya Barat |
| `SBYT` | Jaknot Surabaya Timur |
| `MKS` | Pick N Go Maricaya Makassar |
| `MDN` | Jaknot Medan |

Kode cabang dipakai di badge pilihan dan popover pemilih cabang. Legenda:
`● hijau` tersedia di semua SKU baris, `● kuning` hanya sebagian, `● merah` habis,
`● abu` belum ada data.

## Status Stok

Status dihitung sama seperti Stockline:

| Kondisi | Status |
| --- | --- |
| Minimal satu cabang target tersedia | `Tersedia` |
| Ada data stok, tetapi tidak ada cabang target tersedia | `Habis` |
| SKU tidak ditemukan, produk nonaktif, atau tanpa data stok | `Nonaktif` |

Aturan per tipe cabang JakartaNotebook:

- `TERSEDIA` selalu tersedia.
- `TERSISA` tersedia bila `Sisa N` minimal 1; `Sisa 0` dianggap habis.
- `HABIS` dan `PRE_ORDER` tidak tersedia.

Badge menampilkan sisa stok langsung dari cabang target, misalnya
`GDO · sisa 3, JKTB · sisa 1`. Cabang `TERSEDIA` tampil sebagai kode saja
(mis. `GDO`) karena stoknya tidak dibatasi angka.

Pencocokan SKU memakai `edges[].id` lebih dulu, lalu `edges[].group.code` sebagai cadangan agar SKU berbasis kode grup tetap terbaca.

SKU dianggap valid bila panjangnya **7–9 karakter** dan mengandung huruf/angka. Token pendek seperti kode status atau sisa 4 karakter tidak dianggap SKU.

## Pengaturan

Buka ikon extension untuk mengatur:

- **Cabang target**: 16 cabang JakartaNotebook dikelompokkan Gudang Online, Toko Jaknot, dan Pick N Go. Default 6 cabang yang sama dengan Stockline.
- **Pilihan cabang manual**: jumlah penanda cabang yang tersimpan + tombol hapus semua.
- **Bersihkan cache**: menghapus hasil cek yang tersimpan.

Perubahan pengaturan langsung berlaku pada badge yang sudah tampil tanpa perlu request ulang.

## Cache

- Hasil per SKU disimpan di `chrome.storage.local`.
- Penanda cabang manual disimpan per SKU di `jkmStock.picks.v1` (juga `chrome.storage.local`), jadi otomatis dipakai lagi di order lain dan setelah refresh.
- Saat halaman di-refresh, data stok dari cache dan penanda cabang langsung muncul lagi tanpa perlu klik ulang.
- Data berumur ≤30 menit dipakai ulang tanpa request. Data yang lebih tua tetap ditampilkan sebagai cache dan akan diambil baru saat **Cek Stok** / **Cek Ulang**.
- Cache lebih lama dari 7 hari dibersihkan otomatis.
- Tombol **Cek Ulang** memaksa request baru dan memperbarui cache.

## Tampilan

- Font: **Poppins** (400/500/600/700) dibundel di `fonts/` dan didaftarkan lewat `web_accessible_resources`, jadi tidak bergantung font halaman atau CDN.
- Badge cabang tampil di bawah produk (bukan di samping SKU) dan hanya satu cabang per produk.
- Semua warna, radius, dan shadow memakai design token `--jks-*` yang di-scope ke elemen extension.

## Request JakartaNotebook

Permintaan dilakukan oleh `background.js` (bukan content script) agar tidak terkena CORS halaman Jakmall:

- `POST https://graphql.jakartanotebook.com/graphql/v3`
- Query `JakmallStockCheck` memakai alias per SKU dengan `getProductList(keyword, limit: 20)`.
- Field yang diambil: `edges.id`, `edges.isActive`, `edges.group.code`, `edges.stockAvailabilities`.
- Maksimal 10 SKU per request, timeout 15 detik, retry 2 kali.
- HTTP 404 dianggap endpoint berubah: request dihentikan dan tidak disimpan ke cache.

## File Penting

- `manifest.json`: izin `storage`, host JakartaNotebook, target halaman, popup, dan `web_accessible_resources` untuk font.
- `fonts/poppins-*.woff2`: font Poppins 400–700 (SIL OFL).
- `stock.js`: daftar cabang dan logika status (dipakai background, content, dan popup).
- `background.js`: request GraphQL JakartaNotebook dan cache.
- `content.js`: pembacaan SKU dari card, tombol, penanda cabang, panel SKU tersembunyi, ringkasan, popover, dan bar **Cek Semua**.
- `popup.html` dan `popup.js`: pengaturan cabang target, pilihan cabang manual, dan cache.
- `style.css`: design token, bar, penanda cabang, popover, dan toast.

## Catatan

- SKU dibaca langsung dari card pesanan; tidak perlu membuka popup detail.
- Penanda cabang dipasang ulang otomatis saat daftar pesanan di-render ulang atau lazy load.
- UI juga dirender ulang saat navigasi SPA, halaman kembali aktif (tab/bfcache), dan lewat watchdog ringan tiap 1,5 detik, sehingga tidak hilang setelah refresh atau pindah halaman.
- Jika SKU tidak terdeteksi, card menampilkan penanda manual **SKU tak terdeteksi** dan console browser mencatat teks kandidat dari card tersebut.
- Pilihan cabang dan konfigurasi disimpan di `chrome.storage.local`.
- Setelah mengubah file extension, reload extension di `chrome://extensions` dan refresh halaman Jakmall.
