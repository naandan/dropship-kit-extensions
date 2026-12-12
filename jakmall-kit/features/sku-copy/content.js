/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
(() => {
  const BUTTON_ID = "copy-all-sku-popup-btn";

  function getSkus(modal) {
    const skuRows = modal.querySelectorAll(".affmo__product-sku");

    const skus = [...skuRows]
      .map(row => {
        const firstDiv = row.querySelector("div");
        return firstDiv?.innerText?.trim();
      })
      .filter(Boolean);

    return [...new Set(skus)];
  }

  function showToast(message) {
    const oldToast = document.querySelector("#copy-sku-toast");
    if (oldToast) oldToast.remove();

    const toast = document.createElement("div");
    toast.id = "copy-sku-toast";
    toast.innerText = message;

    Object.assign(toast.style, {
      position: "fixed",
      right: "20px",
      bottom: "20px",
      zIndex: "999999",
      background: "#111827",
      color: "#fff",
      padding: "10px 14px",
      borderRadius: "10px",
      fontSize: "14px",
      fontFamily: "Poppins, sans-serif",
      boxShadow: "0 8px 24px rgba(0,0,0,.2)"
    });

    document.body.appendChild(toast);

    setTimeout(() => toast.remove(), 2200);
  }

  function addCopyButton() {
    const modal = document.querySelector(".modal__core");
    if (!modal) return;

    const header = modal.querySelector(".affmo__modal-omni-header");
    if (!header) return;

    if (modal.querySelector(`#${BUTTON_ID}`)) return;

    const closeButton = header.querySelector("button.mi");
    const button = document.createElement("button");

    button.id = BUTTON_ID;
    button.innerText = "Salin Semua SKU";

    Object.assign(button.style, {
      marginLeft: "auto",
      marginRight: "8px",
      padding: "4px 12px",
      height: "30px",
      border: "none",
      borderRadius: "7px",
      background: "rgb(242, 48, 12)",
      color: "#fff",
      fontSize: "12px",
      fontFamily: "Poppins, sans-serif",
      fontWeight: "500",
      cursor: "pointer"
    });

    button.addEventListener("click", async () => {
      const skus = getSkus(modal);

      if (!skus.length) {
        showToast("SKU tidak ditemukan");
        return;
      }

      await navigator.clipboard.writeText(skus.join("\n"));
      showToast(`${skus.length} SKU berhasil disalin`);
    });

    if (closeButton) {
      header.insertBefore(button, closeButton);
    } else {
      header.appendChild(button);
    }
  }

  const observer = new MutationObserver(() => {
    addCopyButton();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  addCopyButton();
})();
})();
