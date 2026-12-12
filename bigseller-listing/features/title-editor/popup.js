const titleBox = document.getElementById("titles");
const statusBox = document.getElementById("status");

function setStatus(message, state) {
  statusBox.textContent = message;
  statusBox.dataset.state = state;
  statusBox.hidden = !message;
}

async function send(action, titles) {
  const [tab] = await chrome.tabs.query({ active: true });
  if (!tab?.id || !tab.url?.startsWith("https://www.bigseller.com/web/listing/")) {
    setStatus("Buka halaman listing BigSeller terlebih dahulu.", "error");
    return null;
  }
  try {
    return await chrome.tabs.sendMessage(tab.id, { action, titles });
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["features/title-editor/content.js"]
      });
      return await chrome.tabs.sendMessage(tab.id, { action, titles });
    } catch (error) {
      setStatus(
        `Tidak bisa terhubung ke halaman BigSeller. Muat ulang halaman lalu coba lagi. ${error.message || ""}`.trim(),
        "error"
      );
      return null;
    }
  }
}

document.getElementById("copy").addEventListener("click", async () => {
  setStatus("Mengambil judul...", "loading");
  const result = await send("GET_TITLES");
  if (!result) return;
  if (!result.titles?.length) {
    setStatus("Tidak ada judul produk ditemukan. Pastikan tabel produk sudah tampil.", "error");
    return;
  }
  const json = JSON.stringify(result.titles, null, 2);
  try {
    await navigator.clipboard.writeText(json);
    setStatus(`Berhasil menyalin ${result.titles.length} judul sebagai array JSON.`, "success");
  } catch {
    setStatus("Clipboard tidak dapat diakses. Izinkan akses clipboard lalu coba lagi.", "error");
  }
});

document.getElementById("apply").addEventListener("click", async () => {
  const input = titleBox.value.trim();
  let parsed;
  try {
    parsed = JSON.parse(input);
  } catch {
    parsed = null;
  }
  const titles = (Array.isArray(parsed) && parsed.every(title => typeof title === "string")
    ? parsed
    : input.split(/\r?\n/))
    .map(title => title.trim())
    .filter(Boolean);
  if (!titles.length) {
    setStatus("Masukkan judul per baris atau tempel array JSON.", "error");
    return;
  }
  if (!confirm(`Terapkan ${titles.length} judul sesuai urutan produk yang tampil? Periksa urutan sebelum melanjutkan.`)) return;
  setStatus("Sedang menerapkan judul...", "loading");
  const result = await send("APPLY_TITLES", titles);
  if (!result) return;
  setStatus([
    `Selesai: ${result.applied} judul diisi.`,
    result.skipped ? `Dilewati: ${result.skipped} produk.` : "",
    result.message || "Periksa halaman BigSeller dan pastikan perubahan tersimpan."
  ].filter(Boolean).join("\n"), "success");
});