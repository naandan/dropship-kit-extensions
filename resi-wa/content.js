(function () {
  if (window.__resiWaInjected) return;
  window.__resiWaInjected = true;

  const isShopee = location.hostname.includes("seller.shopee.co.id");
  const isBigSeller = location.hostname.includes("b1.bigseller.pro");

  const state = {
    lastText: "",
    lastMessage: ""
  };

  function createPanel() {
    const panel = document.createElement("div");
    panel.id = "resi-wa-panel";

    panel.innerHTML = `
      <div class="rw-head">Resi WA</div>
      <button class="rw-btn" id="rw-extract">Ambil Data PDF</button>
      <button class="rw-btn" id="rw-copy" disabled>Salin Pesan</button>
      <div class="rw-status" id="rw-status">Siap. Tunggu label muncul, lalu klik Ambil Data PDF.</div>
      <textarea id="rw-preview" placeholder="Hasil pesan akan muncul di sini..."></textarea>
      <details>
        <summary>Raw PDF Text</summary>
        <textarea id="rw-raw"></textarea>
      </details>
    `;

    const style = document.createElement("style");
    style.textContent = `
      #resi-wa-panel {
        position: fixed;
        right: 18px;
        top: 175px;
        z-index: 2147483647;
        width: 360px;
        background: #fff;
        color: #111;
        border: 1px solid #ddd;
        border-radius: 8px;
        box-shadow: 0 8px 28px rgba(0,0,0,.25);
        font: 13px Arial, sans-serif;
        padding: 12px;
      }

      #resi-wa-panel .rw-head {
        font-weight: 700;
        margin-bottom: 8px;
      }

      #resi-wa-panel .rw-btn {
        border: 0;
        border-radius: 8px;
        padding: 8px 10px;
        margin: 2px;
        background: #2563eb;
        color: #fff;
        cursor: pointer;
        font-weight: 600;
      }

      #resi-wa-panel .rw-btn:disabled {
        background: #bbb;
        cursor: not-allowed;
      }

      #resi-wa-panel .rw-status {
        font-size: 12px;
        margin: 8px 0;
        color: #444;
      }

      #resi-wa-panel textarea {
        width: 100%;
        min-height: 145px;
        box-sizing: border-box;
        border: 1px solid #ddd;
        border-radius: 8px;
        padding: 8px;
        font: 12px Consolas, monospace;
        color: #111;
        background: #fafafa;
      }

      #resi-wa-panel details textarea {
        min-height: 90px;
        margin-top: 6px;
      }

      #resi-wa-panel summary {
        cursor: pointer;
        margin-top: 8px;
        color: #444;
      }
    `;

    document.documentElement.appendChild(style);
    document.documentElement.appendChild(panel);

    return panel;
  }

  function findBlobPdfUrl() {
    const selectors = [
      'iframe[src^="blob:https://seller.shopee.co.id/"]',
      'embed[src^="blob:https://seller.shopee.co.id/"]',
      'object[data^="blob:https://seller.shopee.co.id/"]',
      '[src^="blob:https://seller.shopee.co.id/"]',
      '[data^="blob:https://seller.shopee.co.id/"]'
    ];

    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el) {
        const url = el.src || el.data;
        if (url?.startsWith("blob:https://seller.shopee.co.id/")) {
          return url;
        }
      }
    }

    throw new Error("Blob PDF tidak ditemukan di halaman. Pastikan label sudah dimuat.");
  }

  function getPdfUrl() {
    const url = window.location.href;
    if (!url.includes("b1.bigseller.pro/temp/label/") || !url.endsWith(".pdf")) {
      throw new Error("Bukan halaman label PDF BigSeller.");
    }
    return url;
  }

  async function fetchPdfArrayBuffer(url) {
    const res = await fetch(url, {
      method: "GET",
      credentials: "include"
    });

    if (!res.ok) {
      throw new Error(`Gagal download PDF: ${res.status}`);
    }

    const buffer = await res.arrayBuffer();

    if (!buffer || buffer.byteLength < 1000) {
      throw new Error("PDF kosong atau tidak valid.");
    }

    return buffer;
  }

  async function extractTextFromPdf(arrayBuffer, setStatus) {
    if (!window.pdfjsLib) {
      throw new Error("pdf.min.js belum ada di folder libs.");
    }

    window.pdfjsLib.GlobalWorkerOptions.workerSrc = window.RESI_WA_CONFIG.pdfWorkerPath;

    const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pages = [];

    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      setStatus(`Extract PDF halaman ${pageNo}/${pdf.numPages}...`);

      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();

      const items = content.items
        .map(item => ({
          str: String(item.str || "").trim(),
          x: item.transform[4],
          y: item.transform[5]
        }))
        .filter(item => item.str);

      items.sort((a, b) => {
        const dy = Math.round(b.y) - Math.round(a.y);
        if (Math.abs(dy) > 3) return dy;
        return a.x - b.x;
      });

      const lines = [];
      let currentY = null;
      let current = [];

      for (const item of items) {
        if (currentY === null || Math.abs(item.y - currentY) <= 3) {
          current.push(item);
          if (currentY === null) currentY = item.y;
        } else {
          lines.push(
            current
              .sort((a, b) => a.x - b.x)
              .map(i => i.str)
              .join(" ")
          );

          current = [item];
          currentY = item.y;
        }
      }

      if (current.length) {
        lines.push(
          current
            .sort((a, b) => a.x - b.x)
            .map(i => i.str)
            .join(" ")
        );
      }

      pages.push(lines.join("\n"));
    }

    return pages.join("\n\n--- PAGE ---\n\n");
  }

  async function copyText(text) {
    await navigator.clipboard.writeText(text);
  }

  const panel = createPanel();
  const extractBtn = panel.querySelector("#rw-extract");
  const copyBtn = panel.querySelector("#rw-copy");
  const statusEl = panel.querySelector("#rw-status");
  const preview = panel.querySelector("#rw-preview");
  const raw = panel.querySelector("#rw-raw");

  const setStatus = (text) => {
    statusEl.textContent = text;
  };

extractBtn.addEventListener("click", async () => {
    try {
      extractBtn.disabled = true;
      copyBtn.disabled = true;

      let url;

      if (isShopee) {
        setStatus("Cari blob PDF di halaman...");
        url = findBlobPdfUrl();
      } else if (isBigSeller) {
        setStatus("Ambil PDF dari halaman...");
        url = getPdfUrl();
      } else {
        throw new Error("Platform tidak dikenali.");
      }

      setStatus("Download PDF...");
      const buffer = await fetchPdfArrayBuffer(url);

      setStatus("Baca teks PDF...");
      const text = await extractTextFromPdf(buffer, setStatus);

      state.lastText = text;
      raw.value = text;

      const parsed = window.ResiParser.parseResiText(text);
      const msg = window.ResiParser.formatWhatsApp(parsed);

      state.lastMessage = msg;
      preview.value = msg;

      copyBtn.disabled = false;

      setStatus("Selesai. Cek hasil lalu salin.");
    } catch (err) {
      console.error(err);
      setStatus("Error: " + err.message);
    } finally {
      extractBtn.disabled = false;
    }
  });

  preview.addEventListener("input", () => {
    state.lastMessage = preview.value;
    copyBtn.disabled = !state.lastMessage.trim();
  });

  copyBtn.addEventListener("click", async () => {
    await copyText(preview.value);
    setStatus("Pesan tersalin.");
  });
})();
