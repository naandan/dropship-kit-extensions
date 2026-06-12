async function ensureOffscreen() {
  const exists = await chrome.offscreen.hasDocument();
  if (exists) return;

  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['BLOBS'],
    justification: 'Convert AVIF to JPG'
  });
}

chrome.runtime.onMessage.addListener(async msg => {
  if (msg.type === 'DOWNLOAD_ONE') {
    await ensureOffscreen();
    chrome.runtime.sendMessage({
      type: 'CONVERT',
      url: msg.url
    });
  }

  if (msg.type === 'READY') {
    chrome.downloads.download({
      url: msg.objectUrl,
      filename: `ae-${Date.now()}.jpg`
    });
  }
});
