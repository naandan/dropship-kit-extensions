// Nilai default sengaja dikosongkan. Semua pengaturan wajib diisi dulu dari
// panel di halaman label sebelum Ambil Data PDF / kirim pesan WA.
// Nilai yang tersimpan di chrome.storage.local akan menggantikan nilai ini.
window.RESI_WA_CONFIG = {
  defaultStoreName: "",
  defaultPhone: "",
  defaultEmail: "",
  defaultSendBaseUrl: "",
  defaultSendApiKey: "",
  defaultSendClientId: "",
  pdfWorkerPath: chrome.runtime.getURL("libs/pdf.worker.min.js")
};
