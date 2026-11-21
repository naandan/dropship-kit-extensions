# Dropship Kit - JakartaNotebook Variant Collector

Kumpulkan data produk dari JakartaNotebook (SKU, harga, berat, dimensi) lalu tempel ke BigSeller.

## Platform

- JakartaNotebook: `www.jakartanotebook.com`
- BigSeller: `www.bigseller.com`

## Halaman Target

Extension berjalan di halaman berikut:

- `https://www.jakartanotebook.com/p/*` -- menambahkan tombol "Add to Collector" (manifest mencakup semua halaman `www.jakartanotebook.com`)
- `https://www.bigseller.com/web/listing/shopee/active/edit/*` -- panel tempel data (edit)
- `https://www.bigseller.com/web/listing/shopee/edit/*` -- panel tempel data (edit)
- `https://www.bigseller.com/web/listing/shopee/add.htm*` -- panel tempel data (add)

## Fitur

- Tombol "Add to Collector" di halaman produk JakartaNotebook
- Otomatis membaca: nama produk, SKU, harga, berat (konversi kg ke gram), dimensi kemasan, dan stok
- Mengambil stok dari GraphQL JakartaNotebook untuk gudang online serta cabang Jabodetabek yang dipakai extension
- Data tersimpan di chrome.storage.local, bisa ditambah dari banyak produk
- Popup untuk melihat, mengedit nama variasi, dan mengedit harga jual; nama variasi duplikat ditandai merah dengan keterangan "Duplikat"
- Aturan kalkulasi harga jual dapat diedit dan disimpan dari popup; default: <10rb x3, sampai 500rb x2, di atas 500rb +500rb, dibulatkan ke kelipatan 5.000 lalu dikurangi 1
- Panel "JN Collector" di BigSeller (edit & add) untuk Tempel Nama dan Tempel Data
- Drag panel untuk memindahkan posisi

## Cara Pakai

### Koleksi Produk dari JakartaNotebook

1. Buka halaman produk di `https://www.jakartanotebook.com/p/...`
2. Klik tombol "Add to Collector" di pojok kanan atas
3. Toast hijau "Produk tersimpan" akan muncul
4. Ulangi untuk produk lain

### Lihat, Edit, dan Hapus

1. Klik icon extension di toolbar Chrome
2. Popup akan menampilkan daftar produk yang sudah dikumpulkan
3. Edit Nama Variasi sesuai kebutuhan (misalnya "Cocktail Smoker - Brown")
   - Jika nama sama dengan variasi lain yang dikumpulkan, input akan ditandai merah dengan keterangan "Duplikat"
4. Edit Harga Jual jika perlu (otomatis terisi hasil kalkulasi, bisa diubah manual)
5. Hapus produk dengan tombol (x) atau "Clear All" untuk hapus semua

### Tempel ke BigSeller

1. Buka halaman edit/add produk BigSeller Shopee
2. Panel "JN Collector" akan muncul di pojok kanan
3. Klik "Tempel Nama" untuk membuat baris variasi sesuai nama (baca dari field Nama Variasi di koleksi)
4. Klik "Tempel Data" untuk mengisi SKU, harga jual, dan berat (cocokkan berdasarkan Nama Variasi)

## Kalkulasi Harga

Klik **Atur Harga** di popup untuk menambah atau menghapus rentang, mengubah batasnya, memilih rumus Kali/Tambah (pengali mendukung desimal, misalnya 2.3), dan mengatur pembulatan. Aturan tersimpan di `chrome.storage.local` dan dipakai saat menghitung harga di popup, export CSV, serta Tempel Data BigSeller.

| Harga JN | Rumus | Contoh |
|---|---|---|
| < 10.000 | x 3, lalu bulatkan | 8.000 x 3 = 24.000 -> 24.999 |
| 10.000 - 500.000 | x 2, lalu bulatkan | 115.900 x 2 = 231.800 -> 234.999 |
| > 500.000 | + 500.000, lalu bulatkan | 600.000 + 500.000 = 1.100.000 -> 1.099.999 |

Pembulatan: `ceil(harga / 5000) * 5000 - 1`

## Catatan

- Berat dari JakartaNotebook otomatis dikonversi dari kg ke gram
- Stok dibaca dari teks status GraphQL hanya untuk Gudang Online Jakarta Barat, Benhil, Central Park Mall, Kelapa Gading, Tangerang, dan Cikupa; status "Tersedia" dicatat sebagai 399, sedangkan status yang memuat "sisa" dicatat sebagai 0
- Dimensi kemasan hanya sebagai referensi (tidak di-paste ke BigSeller)
- Harga yang di-paste ke BigSeller adalah Harga Jual (hasil kalkulasi atau manual)
- Harga asli dari JakartaNotebook tetap tersimpan sebagai referensi

## File Penting

- `manifest.json`: konfigurasi extension
- `jaknot-content.js`: content script untuk JakartaNotebook (tombol add + scraping)
- `bigseller-content.js`: content script untuk BigSeller (panel tempel)
- `popup.html`: tampilan popup
- `popup.js`: logic popup (CRUD, copy names/data)
- `style.css`: desain popup
