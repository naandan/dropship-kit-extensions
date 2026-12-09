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

        const codes = line.match(/\b(?=[A-Z0-9]{7,9}\b)(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]+\b/gi);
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
        /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{7,9}$/i.test(p) &&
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

  /* ------------------------------------------------------------------ */
  /* Parsing berbasis layout PDF                                        */
  /* ------------------------------------------------------------------ */

  const ADDRESS_MARKER_PATTERN = /JALAN|JL\.?|RT|RW|NO\.?|BLOK|KEL\.?|KEC\.?|KOTA|KAB\.?|DESA|DS\.?|KAMPUNG|KP\.?|DUSUN|PERUMAHAN|RUMAH|KOST|LAPAK|DEPAN|KAMAR|MASUK|GUDANG|GANG|GG\.?/i;

  const LAYOUT_STOP_PATTERN = /^(?:Qty\s*Total|Order\s*Id|Package\s*Id|Total\s*(?:Qty|Quantity|Harga)|Subtotal|No\.?\s*Pesanan|Penerima|Pengirim|Alamat|Kurir|Berat|Ongkir|Invoice|Tanggal|No\.?\s*Resi)\b/i;

  const LAYOUT_STOP_ANYWHERE_PATTERN = /Qty\s*Total|Order\s*Id|Package\s*Id|Subtotal|No\.?\s*Pesanan/i;

  function layoutLineText(line) {
    return (line && Array.isArray(line.items) ? line.items : [])
      .map(item => String(item.str || ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function layoutCellText(items) {
    return (Array.isArray(items) ? items : [])
      .map(item => String(item.str || ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeHeaderValue(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function findProductHeader(line) {
    const items = (Array.isArray(line && line.items) ? line.items : [])
      .filter(item => item && String(item.str || "").trim())
      .slice()
      .sort((a, b) => (Number(a.x) || 0) - (Number(b.x) || 0));

    if (!items.length) return null;

    const text = layoutLineText(line);
    const lower = text.toLowerCase();

    const shopeeHeader =
      /product\s*name/i.test(lower) &&
      /seller\s*sku/i.test(lower) &&
      /\b(qty|quantity|jumlah)\b/i.test(lower);

    const genericHeader =
      /nama\s*produk|product\s*name|nama\s*barang/i.test(lower) &&
      (/\bsku\b|kode\s*produk/i.test(lower)) &&
      /\b(qty|quantity|jumlah)\b/i.test(lower);

    if (!shopeeHeader && !genericHeader) return null;

    // Kalau satu item teks sudah menggabungkan beberapa label kolom, posisi x
    // tidak bisa dipercaya. Pakai parser teks biasa.
    for (const item of items) {
      const value = normalizeHeaderValue(item.str);

      if (
        /(product|nama|produk)/.test(value) &&
        (/\bsku\b|kode\s*produk/.test(value))
      ) {
        return null;
      }

      if (
        /\bsku\b/.test(value) &&
        /\b(qty|quantity|jumlah)\b/.test(value)
      ) {
        return null;
      }

      if (
        /(product|nama|produk)/.test(value) &&
        /\b(qty|quantity|jumlah)\b/.test(value)
      ) {
        return null;
      }
    }

    const known = {};
    const others = [];
    const consumed = new Set();
    let otherIndex = 0;

    function addAnchor(key, x) {
      const position = Number(x) || 0;

      if (key === "other") {
        for (const knownKey of Object.keys(known)) {
          if (Math.abs(known[knownKey].x - position) <= 3) return;
        }

        for (const other of others) {
          if (Math.abs(other.x - position) <= 3) return;
        }

        others.push({ key: "other" + otherIndex++, x: position });
        return;
      }

      const otherIndexToRemove = others.findIndex(
        other => Math.abs(other.x - position) <= 3
      );

      if (otherIndexToRemove >= 0) {
        others.splice(otherIndexToRemove, 1);
      }

      if (!known[key] || position < known[key].x) {
        known[key] = { key: key, x: position };
      }
    }

    for (let index = 0; index < items.length; index++) {
      if (consumed.has(index)) continue;

      const item = items[index];
      const value = normalizeHeaderValue(item.str);
      const nextValue =
        index + 1 < items.length
          ? normalizeHeaderValue(items[index + 1].str)
          : "";

      if (!value) continue;

      if (/^seller$/.test(value) && /^sku$/.test(nextValue)) {
        addAnchor("sku", item.x);
        consumed.add(index);
        consumed.add(index + 1);
        continue;
      }

      if (/^kode$/.test(value) && /^produk$/.test(nextValue)) {
        addAnchor("sku", item.x);
        consumed.add(index);
        consumed.add(index + 1);
        continue;
      }

      if (/^product$/.test(value) && /^name$/.test(nextValue)) {
        addAnchor("name", item.x);
        consumed.add(index);
        consumed.add(index + 1);
        continue;
      }

      if (/^nama$/.test(value) && /^(produk|barang)$/.test(nextValue)) {
        addAnchor("name", item.x);
        consumed.add(index);
        consumed.add(index + 1);
        continue;
      }

      if (/\bsku\b|kode\s*produk/.test(value)) {
        addAnchor("sku", item.x);
      } else if (/^(qty|quantity|jumlah)\b/.test(value)) {
        addAnchor("qty", item.x);
      } else if (/product|nama|produk|barang|description/.test(value)) {
        addAnchor("name", item.x);
      } else if (/variasi|variation|varian|ukuran|size|warna|color/.test(value)) {
        addAnchor("variation", item.x);
      } else if (/harga|price|amount|total|subtotal|nilai/.test(value)) {
        addAnchor("price", item.x);
      } else if (/berat|weight/.test(value)) {
        addAnchor("weight", item.x);
      } else if (/^(no|nomor)$/.test(value)) {
        addAnchor("no", item.x);
      } else {
        addAnchor("other", item.x);
      }
    }

    if (!known.sku || !known.qty) return null;

    const anchors = Object.keys(known)
      .map(key => known[key])
      .concat(others)
      .sort((a, b) => a.x - b.x);

    return {
      kind: shopeeHeader ? "shopee" : "bigseller",
      y: line.y,
      anchors: anchors
    };
  }

  function buildColumnRanges(anchors, pageWidth) {
    const sorted = (Array.isArray(anchors) ? anchors : [])
      .slice()
      .sort((a, b) => a.x - b.x);

    const ranges = [];

    for (let index = 0; index < sorted.length; index++) {
      const current = sorted[index];
      const prev = sorted[index - 1];
      const next = sorted[index + 1];

      let start;

      if (prev) {
        start = (prev.x + current.x) / 2;
      } else if (current.key === "sku") {
        start = current.x - 10;
      } else {
        start = -Infinity;
      }

      const end = next
        ? (current.x + next.x) / 2
        : (Number(pageWidth) || 1000) + 100;

      ranges.push({ key: current.key, start: start, end: end });
    }

    return ranges;
  }

  function assignLayoutItem(item, ranges) {
    const center = (Number(item.x) || 0) + (Number(item.width) || 0) / 2;

    for (const range of ranges) {
      if (center >= range.start && center < range.end) return range.key;
    }

    return ranges.length ? ranges[ranges.length - 1].key : "other";
  }

  function findSkuCandidates(text) {
    const matches = String(text || "").match(
      /\b(?=[A-Z0-9._\/-]{7,9}\b)(?=[A-Z0-9._\/-]*[A-Z])(?=[A-Z0-9._\/-]*\d)[A-Z0-9._\/-]+\b/gi
    );

    if (!matches) return [];

    const seen = new Set();
    const result = [];

    for (const match of matches) {
      const sku = match
        .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9/._-]+$/g, "")
        .toUpperCase();

      if (!sku || sku.length < 7 || sku.length > 9) continue;
      if (/^(SPX|JY|JP|CM|IQ|NX|AT)/i.test(sku)) continue;
      if (/^\d+(ML|M|CM|PCS|KG|GR)$/i.test(sku)) continue;
      if (seen.has(sku)) continue;

      seen.add(sku);
      result.push(sku);
    }

    return result;
  }

  function parsePositiveInt(value) {
    const match = String(value || "").match(/\d{1,4}/);
    if (!match) return 0;

    const number = parseInt(match[0], 10);
    return number > 0 ? number : 0;
  }

  function splitSkuAndQty(skuText, qtyText) {
    const rawSku = String(skuText || "")
      .replace(/^(?:seller\s*)?sku\s*[:#]?\s*/i, "")
      .replace(/\s*[xX]\s*\d{1,4}\s*$/, "")
      .trim();

    let sku = "";
    let prefixQty = 0;
    const tokens = rawSku.split(/[\s,;]+/).filter(Boolean);

    for (const token of tokens) {
      let cleaned = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9/._-]+$/g, "");

      if (!cleaned) continue;
      if (/^(sku|total|qty|variasi|variation)$/i.test(cleaned)) continue;

      const prefix = cleaned.match(
        /^(\d{1,3})\s*[-x]\s*([A-Z0-9][A-Z0-9\/._-]+)$/i
      );

      if (prefix) {
        const remainder = prefix[2];

        if (remainder.length >= 7 && remainder.length <= 9) {
          cleaned = remainder;
          prefixQty = parseInt(prefix[1], 10) || 0;
        }
      }

      if (cleaned.length < 7 || cleaned.length > 9) continue;
      if (!/[A-Za-z]/.test(cleaned) || !/\d/.test(cleaned)) continue;
      if (/^\d+(ML|M|CM|PCS|KG|GR)$/i.test(cleaned)) continue;
      if (/^(SPXID|SPX|JY)[A-Z0-9]+$/i.test(cleaned)) continue;

      sku = cleaned.toUpperCase();
      break;
    }

    let qty = parsePositiveInt(qtyText);
    if (!qty && prefixQty) qty = prefixQty;

    return { sku: sku, qty: qty || 1 };
  }

  function parseProductTable(page) {
    const lines = Array.isArray(page && page.lines) ? page.lines : [];
    const products = [];
    const orphans = [];
    let header = null;
    let ranges = null;

    for (const line of lines) {
      const foundHeader = findProductHeader(line);

      if (foundHeader) {
        header = foundHeader;
        ranges = buildColumnRanges(foundHeader.anchors, page.width);
        continue;
      }

      if (!ranges) continue;

      const text = layoutLineText(line);
      if (!text) continue;

      const cells = {};

      for (const item of line.items || []) {
        const key = assignLayoutItem(item, ranges);
        if (!cells[key]) cells[key] = [];
        cells[key].push(item);
      }

      const nameText = layoutCellText(cells.name);
      const skuText = layoutCellText(cells.sku);
      const qtyText = layoutCellText(cells.qty);
      const split = skuText ? splitSkuAndQty(skuText, qtyText) : null;

      if (!split || !split.sku) {
        if (
          LAYOUT_STOP_PATTERN.test(text) ||
          LAYOUT_STOP_ANYWHERE_PATTERN.test(text)
        ) {
          break;
        }
        if (/Product\s*Name|Seller\s*SKU|Nama\s*Produk/i.test(text)) continue;

        if (qtyText) {
          orphans.push({
            name: nameText,
            qty: qtyText,
            raw: skuText,
            candidates: findSkuCandidates(nameText || text)
          });
        }
        continue;
      }

      addProduct(products, split.sku, split.qty);
    }

    return {
      products: products,
      orphans: orphans,
      kind: header ? header.kind : null,
      found: !!header
    };
  }

  function parseProductsFromLayout(layout) {
    const result = {
      products: [],
      orphans: [],
      kind: null,
      headers: 0
    };

    const pages = Array.isArray(layout && layout.pages) ? layout.pages : [];

    for (const page of pages) {
      const pageResult = parseProductTable(page);

      if (!pageResult.found) continue;

      result.headers += 1;
      result.kind = result.kind || pageResult.kind;

      for (const product of pageResult.products) {
        addProduct(result.products, product.sku, product.qty);
      }

      for (const orphan of pageResult.orphans) {
        result.orphans.push(orphan);
      }
    }

    return result;
  }

  function cleanAddressZone(lines) {
    const cleaned = [];
    let markers = 0;

    for (const raw of lines) {
      const value = String(raw || "")
        .replace(/\b(?:SPXID|SPX|JY|JP|CM|IQ|NX|AT)[A-Z0-9]{6,}\b/gi, " ")
        .replace(/\b(?:62|0)8\d{7,13}\b/g, " ")
        .replace(/\b62\d{8,15}\b/g, " ")
        .replace(/\(\s*\+?62\s*\)/gi, " ")
        .replace(/\bHOME\b/gi, " ")
        .replace(/\s{2,}/g, " ")
        .trim();

      if (!value) continue;
      if (/^[A-Z]{2}\d{8,20}$/i.test(value)) continue;
      if (/^(penerima|pengirim|recipient|sender|kepada|no\.?\s*resi|resi|order\s*id|tanggal|date)\b/i.test(value)) {
        continue;
      }

      const wordCount = value.split(/\s+/).length;
      const hasMarker = ADDRESS_MARKER_PATTERN.test(value);
      const cityLike = /^(KOTA|KAB\.?|KEC\.?|KEL\.?|DESA|DS\.?|PROVINSI|JAWA|DKI|SUMATERA|KALIMANTAN|SULAWESI|PAPUA|BALI|BANTEN)\b/i.test(value);

      if (!/[A-Za-z]/.test(value)) continue;
      if (wordCount === 1 && value.length > 20 && /\d/.test(value)) continue;

      if (!hasMarker && !cityLike && wordCount <= 5 && !/\d/.test(value)) {
        continue;
      }

      if (hasMarker) markers += 1;

      if (cleaned[cleaned.length - 1] !== value) cleaned.push(value);
    }

    if (!cleaned.length) return "";
    if (!markers && cleaned.join(" ").length < 20) return "";

    return cleaned.join("\n");
  }

  function findAddressFromLayout(layout) {
    const pages = Array.isArray(layout && layout.pages) ? layout.pages : [];

    for (const page of pages) {
      const lines = Array.isArray(page && page.lines) ? page.lines : [];
      if (!lines.length) continue;

      let receiverHeader = null;
      let senderHeader = null;

      for (const line of lines) {
        for (const item of line.items || []) {
          const value = String(item.str || "").toLowerCase();

          if (!receiverHeader && /penerima|recipient|kepada/.test(value)) {
            receiverHeader = { line: line, item: item };
          }

          if (!senderHeader && /pengirim|sender/.test(value)) {
            senderHeader = { line: line, item: item };
          }
        }
      }

      if (!receiverHeader) continue;

      const headerY = Number(receiverHeader.line.y) || 0;
      const receiverX = Number(receiverHeader.item.x) || 0;
      let xMin = -Infinity;
      let xMax = Infinity;

      if (senderHeader) {
        const senderY = Number(senderHeader.line.y) || 0;
        const senderX = Number(senderHeader.item.x) || 0;

        if (Math.abs(senderY - headerY) <= 8) {
          if (receiverX < senderX) {
            xMax = senderX - 4;
          } else {
            xMin = receiverX - 4;
          }
        }
      }

      const zone = [];

      for (const line of lines) {
        const lineY = Number(line.y) || 0;
        if (!(lineY < headerY - 1)) continue;

        if (senderHeader) {
          const senderY = Number(senderHeader.line.y) || 0;

          if (senderY < headerY && Math.abs(lineY - senderY) <= 8) {
            break;
          }
        }

        const text = layoutLineText(line);
        if (!text) continue;

        if (/^(pengirim|penerima|sender|recipient|kepada)\b/i.test(text)) break;
        if (/Product\s*Name|Seller\s*SKU|Nama\s*Produk|Qty\s*Total|Order\s*Id|Package\s*Id/i.test(text)) {
          break;
        }
        if (/\b(CASHLESS|BERAT|WEIGHT|COD|BATAS|NO\.?\s*PESANAN|JUMLAH|BARANG|ESTIMATED|IN\s*TRANSIT|TOTAL\s*HARGA|SUBTOTAL)\b/i.test(text)) {
          break;
        }

        const items = (line.items || []).filter(item => {
          const center = (Number(item.x) || 0) + (Number(item.width) || 0) / 2;
          return center >= xMin && center <= xMax;
        });

        if (!items.length) continue;

        const value = items
          .map(item => String(item.str || ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();

        if (value) zone.push(value);
      }

      const address = cleanAddressZone(zone);
      if (address) return address;
    }

    return "";
  }

  function findExpectedQty(text) {
    const match = String(text || "").match(
      /(?:Qty\s*Total|Total\s*Qty|Jumlah\s*Total)\s*[:#]?\s*(\d{1,4})/i
    );

    return match ? parseInt(match[1], 10) : null;
  }

  function sumProductQty(products) {
    return (Array.isArray(products) ? products : []).reduce((total, product) => {
      return total + (parseInt(product && product.qty, 10) || 0);
    }, 0);
  }

  function skuExistsInText(sku, text) {
    const value = String(sku || "").replace(/\s+/g, "").toUpperCase();
    if (!value) return false;

    const haystack = String(text || "").replace(/\s+/g, "").toUpperCase();

    if (haystack.includes(value)) return true;
    if (value.includes("/")) {
      return value
        .split("/")
        .filter(Boolean)
        .every(part => haystack.includes(part));
    }

    return false;
  }

  function parseResiDocument(input) {
    const text = String((input && input.text) || "");
    const layout = input && input.layout;
    const textParsed = parseResiText(text);

    const layoutResult = layout
      ? parseProductsFromLayout(layout)
      : { products: [], orphans: [], kind: null, headers: 0 };

    const expectedQty = findExpectedQty(text);
    const layoutUsable =
      layoutResult.headers > 0 && layoutResult.products.length > 0;

    let useLayout = layoutUsable;

    if (layoutUsable && textParsed.products.length) {
      const layoutSkus = new Set(
        layoutResult.products.map(product => product.sku)
      );
      const textSkus = new Set(textParsed.products.map(product => product.sku));
      const textCoversLayout = Array.from(layoutSkus).every(sku =>
        textSkus.has(sku)
      );
      const textHasMore = textSkus.size > layoutSkus.size;
      const textQtyMatches =
        expectedQty == null ||
        sumProductQty(textParsed.products) === expectedQty;

      // Pakai fallback teks hanya kalau ia menemukan SKU yang lebih lengkap
      // dan total qty-nya cocok. Kalau jumlah SKU sama, layout lebih dipercaya.
      if (textCoversLayout && textHasMore && textQtyMatches) {
        useLayout = false;
      }
    }

    const products = useLayout ? layoutResult.products : textParsed.products;
    const parsedQty = sumProductQty(products);
    const layoutAddress = layout ? findAddressFromLayout(layout) : "";
    const address = layoutAddress || textParsed.address;
    const addressSource = layoutAddress ? "layout" : "text";

    const warnings = [];

    if (!address || address === "-") {
      warnings.push("Alamat tidak terdeteksi.");
    }

    if (expectedQty != null && parsedQty !== expectedQty) {
      warnings.push("Qty Total " + expectedQty + ", terbaca " + parsedQty + ".");
    }

    if (useLayout && layoutResult.orphans.length) {
      warnings.push(layoutResult.orphans.length + " baris qty tanpa SKU.");
    }

    if (!products.length) {
      warnings.push("Produk tidak terdeteksi.");
    }

    const missingSku = products.filter(product => !product.sku).length;
    if (missingSku) warnings.push(missingSku + " produk tanpa SKU.");

    const notInText = products.filter(
      product => product.sku && !skuExistsInText(product.sku, text)
    ).length;
    if (notInText) warnings.push(notInText + " SKU tidak ditemukan di teks PDF.");

    return Object.assign({}, textParsed, {
      address: address,
      products: products,
      meta: {
        source: useLayout ? "layout" : "text",
        template: layoutResult.kind || null,
        addressSource: addressSource,
        expectedQty: expectedQty,
        parsedQty: parsedQty,
        warnings: warnings
      }
    });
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
    parseResiDocument,
    formatWhatsApp
  };
})();
