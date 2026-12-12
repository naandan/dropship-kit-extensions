# BigSeller Inventory by Dropship Kit

Satu extension untuk halaman inventory BigSeller.

## Isi

| Fitur | Asal | Fungsi |
| --- | --- | --- |
| Stok Masuk JN | `bigseller-jaknot-stock` | Isi qty stok masuk dari cabang JakartaNotebook yang dipantau. |
| Stok Keluar | `bigseller-stock-helper` | Salin stok tersedia ke input dan checklist produk. |

## Cara Pakai

1. Buka halaman tambah stok masuk/keluar BigSeller.
2. Untuk stok masuk, klik **Isi Stok JN** di header kolom jumlah.
3. Qty default dan cabang dipantau diatur lewat ikon extension.

Logika stok ada di `shared/jaknot-stock.js` dan dipakai juga oleh Jakmall Kit
serta Resi WA.
