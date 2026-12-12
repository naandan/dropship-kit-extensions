let scannedData = null;

const $ = (id) => document.getElementById(id);

function setStatus(message) {
  $("status").textContent = message;
}

function isConnectionError(message) {
  return /Receiving end does not exist|Could not establish connection/i.test(
    String(message || "")
  );
}

function validateResponse(response) {
  if (response?.error) {
    throw new Error(response.message || "Terjadi error.");
  }
  return response;
}

async function sendToContent(action, payload = {}) {
  const tabs = await chrome.tabs.query({ active: true });
  const tab = (tabs || []).find((item) =>
    item?.url?.startsWith("https://seller.shopee.co.id/portal/product/")
  );

  if (!tab?.id) {
    throw new Error("Buka halaman edit produk Shopee terlebih dahulu.");
  }

  try {
    return validateResponse(
      await chrome.tabs.sendMessage(tab.id, { action, payload })
    );
  } catch (error) {
    if (!isConnectionError(error.message)) throw error;

    // Content script belum terpasang (halaman dibuka sebelum extension
    // di-load / di-reload). Pasang sekarang, lalu ulangi sekali.
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["features/variation-editor/content.js"]
    });

    try {
      return validateResponse(
        await chrome.tabs.sendMessage(tab.id, { action, payload })
      );
    } catch (retryError) {
      throw new Error(
        "Halaman Shopee belum siap. Muat ulang halaman lalu coba lagi."
      );
    }
  }
}

function renderFilters(data) {
  const wrapper = $("variationFilters");
  wrapper.innerHTML = "";

  data.variationHeaders.forEach((header) => {
    const values = data.variationOptions[header] || [];

    const group = document.createElement("div");
    group.className = "filter-group";

    const title = document.createElement("div");
    title.className = "filter-title";
    title.textContent = header;
    group.appendChild(title);

    values.forEach((value) => {
      const label = document.createElement("label");
      label.className = "option";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.dataset.variation = header;
      checkbox.value = value;

      const text = document.createElement("span");
      text.textContent = value;

      label.appendChild(checkbox);
      label.appendChild(text);
      group.appendChild(label);
    });

    wrapper.appendChild(group);
  });
}

function collectRule() {
  const match = {};

  document
    .querySelectorAll("#variationFilters input[type='checkbox']:checked")
    .forEach((checkbox) => {
      const variation = checkbox.dataset.variation;
      if (!match[variation]) match[variation] = [];
      match[variation].push(checkbox.value);
    });

  return {
    match,
    update: {
      price: $("priceInput").value.trim(),
      stock: $("stockInput").value.trim(),
      sku: $("skuInput").value.trim()
    }
  };
}

function validateRule(rule) {
  const hasUpdate = rule.update.price || rule.update.stock || rule.update.sku;

  if (!hasUpdate) {
    return "Isi minimal salah satu: Harga, Stok, atau SKU.";
  }

  return null;
}

$("scanBtn").addEventListener("click", async () => {
  try {
    setStatus("Membaca tabel variasi...");

    scannedData = await sendToContent("SCAN_VARIATIONS");

    if (!scannedData?.items?.length) {
      setStatus("Tabel variasi belum terbaca. Pastikan tabel variasi sudah tampil.");
      return;
    }

    renderFilters(scannedData);

    $("variationSection").classList.remove("hidden");
    $("updateSection").classList.remove("hidden");

    setStatus(`Berhasil membaca ${scannedData.items.length} baris variasi.`);
  } catch (error) {
    setStatus(error.message || "Gagal scan variasi.");
  }
});

$("previewBtn").addEventListener("click", async () => {
  try {
    const rule = collectRule();
    const error = validateRule(rule);

    if (error) {
      setStatus(error);
      return;
    }

    const result = await sendToContent("PREVIEW_UPDATE", rule);

    $("preview").classList.remove("hidden");
    $("preview").textContent = result.previewText || "Tidak ada baris yang cocok.";

    setStatus(`${result.count} baris cocok dengan filter.`);
  } catch (error) {
    setStatus(error.message || "Gagal preview.");
  }
});

function openConfirmModal() {
  $("confirmModal").classList.remove("hidden");
}

function closeConfirmModal() {
  $("confirmModal").classList.add("hidden");
}

let pendingApplyRule = null;

$("applyBtn").addEventListener("click", async () => {
  const rule = collectRule();
  const error = validateRule(rule);

  if (error) {
    setStatus(error);
    return;
  }

  pendingApplyRule = rule;
  openConfirmModal();
});

$("cancelApplyBtn").addEventListener("click", () => {
  pendingApplyRule = null;
  closeConfirmModal();
});

$("confirmApplyBtn").addEventListener("click", async () => {
  try {
    if (!pendingApplyRule) return;

    closeConfirmModal();
    setStatus("Menerapkan perubahan...");

    const result = await sendToContent("APPLY_UPDATE", pendingApplyRule);

    $("preview").classList.remove("hidden");
    $("preview").textContent = result.previewText || "";

    setStatus(`Selesai. ${result.updatedCount} baris berhasil diubah.`);
    pendingApplyRule = null;
  } catch (error) {
    setStatus(error.message || "Gagal apply update.");
  }
});