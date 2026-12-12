/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
function getShopeeSKU() {
  const indukSKUs = Array.from(document.querySelectorAll('.product-sku'))
    .map(el => {
      const match = el.textContent.trim().match(/SKU Induk:\s*(.+)/i);
      return match && match[1] !== '-' ? match[1].trim() : null;
    })
    .filter(Boolean);

  const variasiSKUs = Array.from(document.querySelectorAll('.variation-name-info-sku'))
    .map(el => el.textContent.trim())
    .map(text => {
      const match = text.match(/Kode Variasi:\s*(.+)/i);
      return match ? match[1] : null;
    })
    .filter(Boolean);

  return [...new Set([...indukSKUs, ...variasiSKUs])];
}

function getJakmallSKU() {
  return Array.from(document.querySelectorAll('.affmp__product-code'))
    .map(el => el.innerText.trim());
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function expandShopeeProductSkus() {
  if (!window.location.hostname.includes('shopee')) {
    return {
      ok: false,
      message: 'Fitur ini hanya untuk halaman Shopee Seller.'
    };
  }

  let lastHeight = 0;

  while (document.body.scrollHeight !== lastHeight) {
    lastHeight = document.body.scrollHeight;
    window.scrollTo(0, document.body.scrollHeight);
    await wait(1500);
  }

  const buttons = Array.from(document.querySelectorAll('button'))
    .filter(btn => {
      const text = btn.innerText || '';
      return text.includes('Lihat Semua') && text.includes('SKU Produk');
    });

  for (const btn of buttons) {
    btn.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });

    await wait(500);
    btn.click();
    await wait(1000);
  }

  return {
    ok: true,
    count: buttons.length,
    message: `${buttons.length} tombol Lihat Semua diklik.`
  };
}

function detectAndExtract() {
  const host = window.location.hostname;

  if (host.includes('shopee')) {
    return { type: 'Shopee', data: getShopeeSKU() };
  }

  if (host.includes('jakmall')) {
    return { type: 'Jakmall', data: getJakmallSKU() };
  }

  return { type: 'Unknown', data: [] };
}

if (!window.__dropshipKitSkuExtractorListener) {
  window.__dropshipKitSkuExtractorListener = true;

  chrome.runtime.onMessage.addListener((req, sender, sendResponse) => {
    if (req.action === 'GET_SKU') {
      sendResponse(detectAndExtract());
      return;
    }

    if (req.action === 'EXPAND_SHOPEE_SKU') {
      expandShopeeProductSkus()
        .then(sendResponse)
        .catch(error => {
          sendResponse({
            ok: false,
            message: error.message || 'Gagal membuka semua SKU Shopee.'
          });
        });

      return true;
    }
  });
}

})();
