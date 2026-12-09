(function () {
  function cleanText(text) {
    return String(text || "")
      .replace(/\b(?:[A-Za-z] ){2,}[A-Za-z]\b/g, word => word.replace(/ /g, ""))
      .replace(/\r/g, "\n")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function getCourier(resi) {
    const u = (resi || "").toUpperCase();
    if (/^SPX/i.test(u)) return "SPX";
    if (/^JD/i.test(u)) return "J&D";
    if (/^JY\d{8,}/i.test(u)) return "J&T";
    if (/^JP/i.test(u)) return "JNE";
    if (/^CM/i.test(u)) return "JNE";
    if (/^00\d+/i.test(u)) return "SICEPAT";
    if (/^IQ/i.test(u)) return "IDEXPRESS";
    if (/^NX/i.test(u)) return "NINJA";
    if (/^AT/i.test(u)) return "ANTERAJA";
    if (/^[A-Z]{2}\d{8,}/i.test(resi)) return u.replace(/[\d]/g, "").trim();
    return "Resi";
  }

  function getStoreName(text) {
    const cfg = window.RESI_WA_CONFIG || {};
    const m = cleanText(text).match(/Pengirim[:\s]+([A-Z0-9 ._-]{3,50})/i);
    let name = m ? m[1].trim() : cfg.defaultStoreName || "Nama Toko";
    name = name.replace(/([a-z])([A-Z])/g, "$1 $2");
    return name.replace(/\bSPXID[A-Z0-9]{8,30}\b/gi, "").trim();
  }

  function getStoreConfig() {
    const cfg = window.RESI_WA_CONFIG || {};
    return {
      phone: cfg.defaultPhone || "",
      email: cfg.defaultEmail || ""
    };
  }

  function findResi(text) {
    const t = cleanText(text);

    const m =
      t.match(/No\.?\s*Resi[:\s]+([A-Z0-9]{8,30})/i) ||
      t.match(/\bJY\d{8,20}\b/i) ||
      t.match(/\bSPXID[0-9A-Z]{8,30}\b/i) ||
      t.match(/\b00\d{8,20}\b/);

    return m ? (m[1] || m[0]).toUpperCase() : "-";
  }

  function findAddress(text) {
  const lines = cleanText(text)
    .split("\n")
    .map(s => s.trim())
    .filter(Boolean);

  const start = lines.findIndex(l => /Penerima/i.test(l));
  const end = lines.findIndex(l =>
    /CASHLESS|Berat|Weight|COD|Batas|No\.?\s*Pesanan|Jumlah|Barang|Order\s*Id|Estimated\s*Date|In\s*transit/i.test(l)
  );

  let zone = start >= 0 && end > start
    ? lines.slice(start + 1, end)
    : [];

  zone = zone
    .map(l => l.trim())
    .filter(Boolean)
    .filter(l => !/^HOME$/i.test(l))
    .filter(l => !/^[A-Z]{2}\d{8,20}$/i.test(l))
    .filter(l => !/^62\d{8,15}$/.test(l))
    .filter(l => !/^0\d{8,15}$/.test(l))
    .filter(l => !/\(\s*\+?62\s*\)|\b0\d{8,15}\b|\b62\d{8,15}\b/i.test(l))
    .map(l => l.replace(/\s*62\d{8,15}\s*/g, "").trim())

    // buang tracking number yang nempel di baris area box
    .map(l => l.replace(/\bSPXID[A-Z0-9]{8,30}\b/gi, "").trim())

    // buang alamat pengirim kanan, tapi jangan hapus kalau memang alamat penerima mengandung KOTA JAKARTA
    .map(l => {
      const hasReceiverMarker =
        /JALAN|JL\.|RT\.|RW\.|NO\.|BLOK|DEPAN|KAMAR|KOST|RUMAH|MASUK|PERUMAHAN|\(|\)|,/i.test(l);

      if (!hasReceiverMarker) {
        return l.replace(/\bKOTA JAKARTA BARAT\b/gi, "").trim();
      }

      // kasus: "Jalan Madrasah ... KOTA JAKARTA BARAT"
      // biarkan dulu karena bisa jadi kota penerima
      return l;
    }).map(l => {
      let s = l.replace(/\s*62\d{8,15}\s*/g, "").trim();

      const hasReceiverMarker =
        /JALAN|JL\.|RT\.|RW\.|NO\.|BLOK|KOST|RUMAH|UD\.|LAPAK|MASUK|PERUMAHAN|\(|\)|,/i.test(s);

      const jakartaBaratAtEnd = /\bKOTA JAKARTA BARAT\s*$/i.test(s);

      if (hasReceiverMarker && jakartaBaratAtEnd) {
        s = s.replace(/\s*\bKOTA JAKARTA BARAT\b\s*$/i, "").trim();
      }

      return s.replace(/\s{2,}/g, " ").trim();
    })

    // buang baris box wilayah bawah alamat
    .filter(l => {
      if (!l) return false;

      const upper = l.toUpperCase();
      const wordCount = upper.split(/\s+/).length;

      const hasAddressMarker =
        /JALAN|JL\.|RT\.|RW\.|NO\.|BLOK|DESA|DS\.|KAMPUNG|KP\.|DUSUN|KOST|RUMAH|LAPAK|DEPAN|KAMAR|MASUK|PERUMAHAN|\(|\)|,/i.test(l);

      // contoh:
      // KOTA SURABAYA
      // KAB. BEKASI
      // TAMBAKSARI Gading
      // CIKARANG PUSAT Hegarmukti
      // KOTA JAKARTA BARAT CENGKARENG
      if (!hasAddressMarker && wordCount <= 5) return false;

      // baris sisa cuma kota/kab/kec/desa
      if (/^(KOTA|KAB\.?)\s+[A-Z .]+$/i.test(l) && wordCount <= 5) return false;

      return true;
    })
    .filter(Boolean);

  // kalau baris terakhir kepotong karena filter terlalu agresif, ambil baris provinsi/kota final dari sebelum box
  // contoh: JAKARTA / JAWA BARAT / JAWA TIMUR
  const rawZone = start >= 0 && end > start ? lines.slice(start + 1, end) : [];
  for (const l of rawZone) {
    const cleaned = l
      .replace(/\bSPXID[A-Z0-9]{8,30}\b/gi, "")
      .replace(/\bJY\d{8,20}\b/gi, "")
      .replace(/\s*62\d{8,15}\s*/g, "")
      .replace(/\s*KOTA JAKARTA BARAT\s*$/i, "")
      .trim();

    if (
      /(JAWA BARAT|JAWA TIMUR|JAWA TENGAH|DKI JAKARTA|JAKARTA)$/i.test(cleaned) &&
      !zone.includes(cleaned) &&
      !/^(KOTA|KAB\.?)\s+[A-Z .]+$/i.test(cleaned)
    ) {
      zone.push(cleaned);
    }
  }

  return zone.length ? zone.join("\n") : "-";
}

  function addProduct(results, sku, qty) {
    const normalizedSku = String(sku || "").toUpperCase();
    const amount = Math.max(1, parseInt(qty, 10) || 1);

    const existing = results.find(r => r.sku === normalizedSku);
    if (existing) {
      existing.qty = String((parseInt(existing.qty, 10) || 0) + amount);
      return;
    }

    results.push({ sku: normalizedSku, qty: String(amount) });
  }

  function findProducts(text) {
    const lines = cleanText(text)
      .split("\n")
      .map(s => s.trim())
      .filter(Boolean);

    if (lines.some(line => /Product Name.*Seller SKU.*Qty/i.test(line))) {
      const results = [];
      let started = false;
      let totalQty = 0;

      for (const line of lines) {
        if (/Product Name.*Seller SKU.*Qty/i.test(line)) {
          started = true;
          continue;
        }

        if (!started) continue;

        const totalMatch = line.match(/Qty Total:\s*(\d{1,3})/i);
        if (totalMatch) {
          totalQty = parseInt(totalMatch[1], 10) || 0;
          break;
        }
        if (/Order ID|Package ID/i.test(line)) break;

        const codes = line.match(/\b(?=[A-Z0-9]{4,14}\b)(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]+\b/gi);
        if (!codes || !codes.length) continue;

        const lineQty = line.match(/\s(\d{1,3})\s*$/);
        addProduct(results, codes[0], lineQty ? lineQty[1] : 1);
      }

      // Kalau cuma satu produk dan qty barisnya tidak terbaca, pakai Qty Total.
      if (results.length === 1 && totalQty > 0) {
        results[0].qty = String(totalQty);
      }

      return results;
    }

    const results = [];
    let started = false;

    for (const raw of lines) {
      const line = raw.trim();

      if (/Nama\s*Produk|SKU|Variasi|Qty/i.test(line)) {
        started = true;
        continue;
      }

      if (!started) continue;
      if (/^Pesan[:\s]|No\.?\s*Pesanan|Batas|Berat/i.test(line)) break;

      const parts = line.split(/\s+/);

      const skuIndex = parts.findIndex(p =>
        /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,14}$/i.test(p) &&
        !/^\d+(ML|M|CM|PCS|KG|GR)$/i.test(p) &&
        !/^SPX/i.test(p) &&
        !/^2606/i.test(p)
      );

      if (skuIndex === -1) continue;

      const sku = parts[skuIndex].toUpperCase();
      const qtyMatch = line.match(/\s(\d{1,3})\s*$/);
      addProduct(results, sku, qtyMatch ? qtyMatch[1] : 1);
    }

    return results;
  }

  function parseResiText(text) {
    const resi = findResi(text);
    const storeName = getStoreName(text);
    const store = getStoreConfig();

    return {
      courier: getCourier(resi),
      resi,
      storeName,
      phone: store.phone || "",
      email: store.email || "",
      address: findAddress(text),
      products: findProducts(text)
    };
  }

  function formatWhatsApp(parsed) {
    const products = parsed.products?.length
      ? parsed.products.map(p => `${p.sku}  ${p.qty}`).join("\n")
      : "-";

    return [
      `${parsed.courier || "Resi"} :`,
      parsed.resi || "-",
      "",
      parsed.storeName || "Nama Toko",
      parsed.phone || "",
      "",
      "To : ",
      parsed.address || "-",
      "",
      "SKU Produk : ",
      products,
      "",
      `Email : ${parsed.email || ""}`
    ].join("\n");
  }

  window.ResiParser = {
    parseResiText,
    formatWhatsApp
  };
})();
