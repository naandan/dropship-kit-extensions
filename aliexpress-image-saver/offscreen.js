chrome.runtime.onMessage.addListener(async msg => {
  if (msg.type !== 'CONVERT') return;

  const res = await fetch(msg.url);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);

  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0);

  const jpg = await canvas.convertToBlob({
    type: 'image/jpeg',
    quality: 0.95
  });

  const objectUrl = URL.createObjectURL(jpg);

  chrome.runtime.sendMessage({
    type: 'READY',
    objectUrl
  });
});
