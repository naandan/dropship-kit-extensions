// Nilai default. Bisa diedit dari panel "Pengaturan Toko" di halaman label.
// Nilai yang tersimpan di chrome.storage.local akan menggantikan nilai ini.
window.RESI_WA_CONFIG = {
  defaultStoreName: "Fynzy Store",
  defaultPhone: "081294935806",
  defaultEmail: "cucupsupriatna018@gmail.com",
  defaultSendBaseUrl: "https://chatline.aeria.my.id",
  defaultSendApiKey: "",
  defaultSendClientId: "",
  pdfWorkerPath: chrome.runtime.getURL("libs/pdf.worker.min.js")
};
