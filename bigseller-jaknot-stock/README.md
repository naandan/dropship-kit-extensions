# Dropship Kit - BigSeller JakartaNotebook Stock Filler

Isi jumlah stok masuk di halaman **Tambah Stok Masuk** BigSeller dari stok cabang JakartaNotebook yang sedang dipantau. SKU dibaca langsung dari tabel, lalu qty diisi otomatis sesuai aturan cabang.

## Platform

- BigSeller: `www.bigseller.com`
- JakartaNotebook (GraphQL): `graphql.jakartanotebook.com`

## Halaman Target

`https://www.bigseller.com/web/inventory/inout/list/add/page.htm?inoutType=in*`

Tombol hanya muncul di halaman stok masuk (`inoutType=in`), bukan di halaman
stok keluar (`inoutType=out`).

## Cara Pakai

1. Buka halaman tambah stok masuk BigSeller dan tambahkan SKU ke tabel.
2. Klik tombol **Isi Stok JN** di header kolom **Jumlah Penambahan Stok**.
3. Tombol menampilkan progress `Cek 20/100`, lalu ringkasan `98 terisi · 2 kosong`.
4. Qty terisi otomatis. Isian manual yang sudah ada akan **ditimpa**.
5. Badge kecil di bawah SKU menunjukkan sumber qty: `GDO · Tersedia → 299`, `SBYB · Sisa 9`, `Habis`, `Tidak ditemukan`, atau `Nonaktif`. Untuk SKU gabungan seperti `7COT1DBL/7CHTADBL`, badge menampilkan `1/2 ready` atau `2/2 ready`.
6. Kalau tabel berubah (tambah/hapus SKU, render ulang), badge dipasang lagi otomatis berdasarkan hasil terakhir. Klik tombol lagi untuk mengambil data baru.

## Aturan Qty

Hanya cabang yang dicentang di popup yang dihitung.

| Kondisi cabang | Qty yang diisi |
| --- | --- |
| Minimal satu cabang `TERSEDIA` | Qty default dari popup (299/399/angka lain) |
| Tidak ada `TERSEDIA`, ada `TERSISA` | `Sisa` tertinggi di antara cabang monitor (contoh 7, 9, 8 → `9`) |
| Hanya `HABIS` / `PRE_ORDER` | Input dibiarkan kosong + badge |
| SKU tidak ditemukan | Input dibiarkan kosong + badge `Tidak ditemukan` |
| Produk nonaktif | Input dibiarkan kosong + badge `Nonaktif` |
| Request gagal | Input tidak diubah + badge `Gagal cek` |

### SKU gabungan (tanda `/`)

Kalau satu baris berisi beberapa SKU seperti `7COT1DBL/7CHTADBL`, semua SKU di dalamnya dicek satu per satu:

- Kalau ada SKU yang punya cabang `TERSEDIA`, qty diisi default (299/399).
- Kalau tidak ada `TERSEDIA`, diambil **Sisa tertinggi** di antara SKU yang ready.
- SKU yang tidak ready diabaikan; qty tetap terisi selama minimal satu SKU ready.
- Badge menampilkan jumlah SKU ready, misalnya `GDO · Tersedia → 299 · 1/2 ready` atau `CKP · Sisa 9 · 2/2 ready`.
- Arahkan kursor ke badge untuk melihat rincian per SKU (cabang dan status masing-masing).
- Kalau semua SKU tidak ready, input dibiarkan kosong dengan badge `Habis` / `Tidak ditemukan` / `Nonaktif`.

Catatan: berbeda dari `jakmall-stock-checker`, extension ini **tidak memakai ambang `Sisa ≥ N`**. Semua cabang `TERSISA` dihitung karena tujuannya mengambil jumlah sisa, bukan menentukan status ready.

## Pengaturan

Buka ikon extension untuk mengatur:

- **Qty default**: dipakai saat ada cabang `TERSEDIA`. Default `299`, bisa diubah (misalnya `399`).
- **Cabang yang dipantau**: 16 cabang JakartaNotebook dikelompokkan Gudang Online, Toko Jaknot, dan Pick N Go. Default 6 cabang yang sama dengan Jakmall Stock Checker.

Pengaturan disimpan di `chrome.storage.local` dengan key `bsjnStock.config.v1`. Karena extension terpisah, daftar cabang **tidak otomatis sinkron** dengan extension Jakmall Stock Checker.

## Request JakartaNotebook

- Request dilakukan oleh `background.js` (bukan content script) agar tidak terkena CORS halaman BigSeller.
- `POST https://graphql.jakartanotebook.com/graphql/v3`
- Query `JakmallStockCheck` memakai alias per SKU dengan `getProductList(keyword, limit: 20)`.
- Field yang diambil: `edges.id`, `edges.isActive`, `edges.group.code`, `edges.stockAvailabilities`.
- Maksimal 10 SKU per request, timeout 15 detik, retry 2 kali.
- HTTP 404 dianggap endpoint berubah: request dihentikan dan baris ditandai gagal.
- Setiap klik selalu mengambil data baru (tanpa cache).

## File Penting

- `manifest.json`: izin `storage`, host JakartaNotebook, popup, background, dan target halaman BigSeller.
- `stock.js`: daftar cabang, normalisasi SKU/cabang, dan `evaluateStock` (dipakai background, content, dan popup).
- `background.js`: request GraphQL JakartaNotebook.
- `content.js`: tombol, pembacaan tabel, pengisian qty, badge, dan observer re-render.
- `popup.html` dan `popup.js`: pengaturan qty default dan cabang monitor.
- `style.css`: style tombol dan badge (`bsjn-*`).

## Catatan

- Qty ditulis lewat native value setter + event `input`/`change` supaya state Vue BigSeller ikut berubah.
- Untuk baris yang di-expand menjadi beberapa rak, hanya input qty pertama di baris itu yang diisi.
- SKU diambil dari `span[autoid^="sku_"]` dan input dari `input[autoid^="quantity_in_storage_"]`; kalau struktur halaman BigSeller berubah, sesuaikan selector di `content.js`.
- Setelah mengubah file extension, reload extension di `chrome://extensions` lalu refresh halaman BigSeller.
