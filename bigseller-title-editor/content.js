(() => {
  if (window.__bigSellerTitleHelperInstalled) return;
  window.__bigSellerTitleHelperInstalled = true;

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  function productRows() {
    const rowSelector = "tr.vxe-body--row";
    const fixedColumnSelector = ".vxe-table--fixed-left-wrapper, .vxe-table--fixed-right-wrapper";
    const bodyWrappers = [...document.querySelectorAll(".vxe-table--body-wrapper")]
      .filter(wrapper => !wrapper.closest(fixedColumnSelector));
    const rows = (bodyWrappers.length
      ? bodyWrappers.flatMap(wrapper => [...wrapper.querySelectorAll(rowSelector)])
      : [...document.querySelectorAll(rowSelector)]
        .filter(row => !row.closest(fixedColumnSelector)))
      .filter(row => row.querySelector(".product_name"));
    const seen = new Set();

    return rows.filter(row => {
      const product = row.querySelector(".product_name");
      const productId = row.querySelector("[data-product-id], [data-id]");
      const identity = row.getAttribute("rowid") ||
        row.getAttribute("data-rowid") ||
        row.getAttribute("data-row-key") ||
        productId?.getAttribute("data-product-id") ||
        productId?.getAttribute("data-id") ||
        product?.textContent.trim();

      if (!identity || seen.has(identity)) return false;
      seen.add(identity);
      return true;
    });
  }

  function getTitle(row) {
    const textarea = row.querySelector(".product_name textarea");
    if (textarea) return textarea.value.trim();
    const titleEl = row.querySelector(".product_name .line_ellipsis");
    if (titleEl) return titleEl.textContent.trim();
    // Beberapa tampilan BigSeller menampilkan judul dalam elemen lain.
    const text = row.querySelector(".product_name")?.innerText || "";
    return text.split("\n").map(s => s.trim()).filter(Boolean)
      .find(s => !/FURNIBOX NEW SHOPEE/i.test(s)) || "";
  }

  function uniqueTitles(titles) {
    const seen = new Set();
    return titles.filter(title => {
      const normalized = title.replace(/\s+/g, " ").trim().toLocaleLowerCase();
      if (!normalized || seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
  }

  function findTextarea(row) {
    return row.querySelector(".product_name textarea.ant-input, .product_name textarea");
  }

  async function editRow(row, newTitle) {
    let textarea = findTextarea(row);

    if (!textarea) {
      const clickTarget = row.querySelector(".product_name .line_ellipsis") ||
                          row.querySelector(".product_name");
      if (!clickTarget) return false;
      clickTarget.click();
      await sleep(250);
      textarea = findTextarea(row);
    }

    if (!textarea) return false;

    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype, "value"
    )?.set;

    if (setter) setter.call(textarea, newTitle);
    else textarea.value = newTitle;

    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    textarea.dispatchEvent(new Event("change", { bubbles: true }));
    await sleep(100);

    // Pindah fokus agar aplikasi dapat memproses perubahan yang bergantung pada blur.
    textarea.blur();
    await sleep(250);
    return true;
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "GET_TITLES") {
      const titles = uniqueTitles(productRows().map(getTitle).filter(Boolean));
      sendResponse({ titles });
      return;
    }

    if (message.action === "APPLY_TITLES") {
      (async () => {
        const rows = productRows();
        const titles = Array.isArray(message.titles) ? message.titles : [];
        const total = Math.min(rows.length, titles.length);
        let applied = 0;

        for (let i = 0; i < total; i++) {
          const title = String(titles[i] ?? "").trim();
          if (!title) continue;
          try {
            if (await editRow(rows[i], title)) applied++;
          } catch (error) {
            console.error("Gagal mengubah judul baris", i + 1, error);
          }
        }

        sendResponse({
          applied,
          skipped: Math.max(0, titles.length - applied),
          message: titles.length > rows.length
            ? `Ada ${titles.length - rows.length} judul lebih banyak daripada produk yang tampil; sisanya tidak diterapkan.`
            : "Perubahan mungkin perlu dikonfirmasi atau disimpan melalui halaman BigSeller."
        });
      })();
      return true;
    }
  });
})();