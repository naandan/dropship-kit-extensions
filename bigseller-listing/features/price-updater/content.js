/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
(() => {
    if (window.__BS_PU_EXT__) return;
    window.__BS_PU_EXT__ = true;

    function setValue(input, value) {
        if (!input) return;
        try {
            input.focus();

            const setter = Object.getOwnPropertyDescriptor(
                HTMLInputElement.prototype,
                "value"
            )?.set;

            if (setter) {
                setter.call(input, String(value ?? ""));
            } else {
                input.value = String(value ?? "");
            }

            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.dispatchEvent(new Event("change", { bubbles: true }));
            input.dispatchEvent(new Event("blur", { bubbles: true }));
        } catch (e) {
            console.warn("Gagal set nilai input:", e);
        }
    }

    function isTikTok() {
        return location.href.includes("/tiktok/");
    }

    function getRows() {
        if (isTikTok()) {
            return document.querySelectorAll(".bs_new_standard_table tbody tr");
        }
        return document.querySelectorAll("tr.vxe-body--row");
    }

    function getSkuInput(row) {
        if (isTikTok()) {
            return row.querySelector("input.ant-input");
        }
        return row.querySelector('input[autoid^="variation_sku_text_"]');
    }

    function getPriceInput(row) {
        if (isTikTok()) {
            return row.querySelector("input.prefix_ipt");
        }
        return row.querySelector('input[autoid^="variation_price_text_"]');
    }

    function getVariantName(row) {
        const el = row.querySelector("td:nth-child(2)");
        return el ? el.innerText.trim() : "";
    }

    function parsePriceValue(val) {
        if (!val) return 0;
        var cleaned = String(val).replace(/[^0-9]/g, '');
        return parseInt(cleaned, 10) || 0;
    }

    function scanSkus() {
        const rows = getRows();
        if (rows.length === 0) return [];

        const result = [];
        for (let i = 0; i < rows.length; i++) {
            const skuInput = getSkuInput(rows[i]);
            const variant = getVariantName(rows[i]);
            const priceInput = getPriceInput(rows[i]);

            if (skuInput && skuInput.value.trim()) {
                result.push({
                    sku: skuInput.value.trim(),
                    variant: variant,
                    rowIndex: i,
                    currentPrice: priceInput ? parsePriceValue(priceInput.value) : 0
                });
            }
        }
        return result;
    }

    function applyPrices(prices) {
        const rows = getRows();
        if (rows.length === 0) return 0;

        let updated = 0;

        for (let i = 0; i < rows.length; i++) {
            const skuInput = getSkuInput(rows[i]);
            if (!skuInput) continue;

            const sku = skuInput.value.trim().toUpperCase();
            const priceEntry = prices[sku];

            if (!priceEntry) continue;

            const priceInput = getPriceInput(rows[i]);
            if (!priceInput) continue;

            const currentVal = parsePriceValue(priceInput.value);
            if (priceEntry.sellPrice > 0 && priceEntry.sellPrice > currentVal) {
                setValue(priceInput, String(priceEntry.sellPrice));
                updated++;
            }
        }

        return updated;
    }

    chrome.runtime.onMessage.addListener(function (
        message,
        sender,
        sendResponse
    ) {
        switch (message.action) {
            case "scanSkus":
                sendResponse({ skus: scanSkus() });
                break;
            case "applyPrices":
                var count = applyPrices(message.prices);
                sendResponse({ updated: count });
                break;
        }
    });
})();

})();
