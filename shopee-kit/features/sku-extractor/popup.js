let mode = 'text'; // default

const status = document.getElementById('status');
const btnText = document.getElementById('modeText');
const btnArray = document.getElementById('modeArray');
const btnExpandShopeeSku = document.getElementById('expandShopeeSku');

function runContentAction(action, callback) {
  chrome.tabs.query({ active: true }, ([tab]) => {
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['features/sku-extractor/content.js']
    }, () => {
      chrome.tabs.sendMessage(tab.id, { action }, callback);
    });
  });
}

// toggle UI
btnText.onclick = () => {
  mode = 'text';
  btnText.classList.add('active');
  btnArray.classList.remove('active');
};

btnArray.onclick = () => {
  mode = 'array';
  btnArray.classList.add('active');
  btnText.classList.remove('active');
};

// main action
document.getElementById('copySku').addEventListener('click', async () => {
  runContentAction('GET_SKU', async (response) => {
    if (!response || !response.data) {
      status.innerText = 'Gagal ambil SKU';
      return;
    }

    if (response.data.length === 0) {
      status.innerText = 'SKU tidak ditemukan';
      return;
    }

    let text;

    text = mode === 'array'
    ? JSON.stringify(response.data, null, 2)
    : response.data.join('\n');

    try {
      await navigator.clipboard.writeText(text);
      status.innerText = `${response.data.length} SKU tersalin (${response.type})`;

      setTimeout(() => window.close(), 800);
    } catch {
      status.innerText = 'Gagal copy';
    }
  });
});

btnExpandShopeeSku.addEventListener('click', () => {
  status.innerText = 'Membuka semua SKU Shopee... Pastikan tampilan produk dalam mode list.';
  btnExpandShopeeSku.disabled = true;

  runContentAction('EXPAND_SHOPEE_SKU', (response) => {
    btnExpandShopeeSku.disabled = false;

    if (!response || !response.ok) {
      status.innerText = response?.message || 'Gagal membuka semua SKU Shopee.';
      return;
    }

    status.innerText = `${response.message} Sekarang klik Salin SKU.`;
  });
});
