let mode = 'text'; // default

const status = document.getElementById('status');
const btnText = document.getElementById('modeText');
const btnArray = document.getElementById('modeArray');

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
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['content.js']
  }, () => {
    chrome.tabs.sendMessage(
      tab.id,
      { action: 'GET_SKU' },
      async (response) => {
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
      }
    );
  });
});
