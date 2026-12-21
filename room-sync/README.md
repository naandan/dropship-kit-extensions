# Room Sync Gateway

Gateway KV kecil untuk berbagi data variasi dan list variasi Shopee antar profil Chrome/akun Shopee.

Tanpa auth: kode room (8 karakter acak) adalah kunci akses. Data tidak sensitif dan room otomatis kedaluwarsa saat tidak digunakan.

## Deploy ke Cloudflare Workers

1. Install Wrangler dan login:

   ```powershell
   npx wrangler login
   ```

2. Buat KV namespace:

   ```powershell
   cd room-sync
   npx wrangler kv namespace create ROOMS
   ```

3. Salin `id` namespace ke `wrangler.toml` (ganti `REPLACE_WITH_KV_NAMESPACE_ID`).

4. Deploy:

   ```powershell
   npx wrangler deploy
   ```

5. Salin URL Worker (misal `https://dropship-room-sync.xxx.workers.dev`) ke kolom **URL worker** di panel Copier Shopee.

Kalau memakai domain sendiri, tambahkan host tersebut ke `host_permissions` di `shopee-kit/manifest.json`.

## Cara Kerja

- `POST /api/rooms` — buat room baru, body `{ "payload": { "data": {...}, "list": {...} } }`.
- `PUT /api/rooms/:code` — timpa isi room dan perpanjang TTL.
- `GET /api/rooms/:code` — ambil isi room dan perpanjang TTL.
- `DELETE /api/rooms/:code` — hapus room.
- `GET /` — cek service hidup dan lihat TTL default.

Setiap akses `GET`/`PUT` memperpanjang TTL idle. Default TTL 3 hari (`ROOM_TTL_SECONDS` di `wrangler.toml`), otomatis dihapus oleh Cloudflare KV setelahnya. Ukuran payload maksimal 64 KB.

## Test Lokal

```powershell
node room-sync/test.mjs
```
