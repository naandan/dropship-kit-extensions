# Jakmall Kit by Dropship Kit

Satu extension untuk halaman Kelola Pesanan Jakmall.

## Isi

| Fitur | Asal | Fungsi |
| --- | --- | --- |
| Order Copier | `jakmall-order-copier` | Pilih dan salin nomor pesanan Shopee/TikTok. |
| SKU Copy | `jakmall-sku-copy` | Salin semua SKU dari popup detail produk. |
| Stock Checker | `jakmall-stock-checker` | Cek stok SKU di JakartaNotebook dan tandai cabang order. |

## Cara Pakai

1. Buka `jakmall.com/mitra/purchase-history`.
2. Tombol salin pesanan dan salin SKU muncul di halaman.
3. Klik **Cek Stok** / **Cek Semua** untuk melihat ketersediaan cabang beserta sisa stoknya.
4. Atur cabang target lewat ikon extension.

Logika stok ada di `shared/jaknot-stock.js` dan dipakai juga oleh BigSeller
Inventory serta Resi WA.
