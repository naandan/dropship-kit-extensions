function getShopeeSKU() {
  return Array.from(document.querySelectorAll('.variation-name-info-sku'))
    .map(el => el.textContent.trim())
    .map(text => {
      const match = text.match(/Kode Variasi:\s*(.+)/i);
      return match ? match[1] : null;
    })
    .filter(Boolean)
    .reverse();
}

function getJakmallSKU() {
  return Array.from(document.querySelectorAll('.affmp__product-code'))
    .map(el => el.innerText.trim());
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

chrome.runtime.onMessage.addListener((req, sender, sendResponse) => {
  if (req.action === 'GET_SKU') {
    sendResponse(detectAndExtract());
  }
});