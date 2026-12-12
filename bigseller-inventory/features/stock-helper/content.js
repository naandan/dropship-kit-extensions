/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
// =======================
// HALAMAN
// =======================
function getInoutType() {
    try {
        return (new URLSearchParams(window.location.search).get("inoutType") || "").toLowerCase();
    } catch (_) {
        return "";
    }
}

// Salin stok hanya dipakai di halaman stok keluar.
function isStockOutPage() {
    return (
        window.location.pathname.includes("/web/inventory/inout/list/add/page.htm") &&
        getInoutType() === "out"
    );
}

// =======================
// COPY STOCK BUTTON
// =======================
function createButton() {
    if (!isStockOutPage()) {
        const existing = document.getElementById("copy-stock-btn");
        if (existing) existing.remove();
        return;
    }

    const target = document.querySelector(".qty_el");
    if (!target) return;

    if (document.getElementById("copy-stock-btn")) return;

    const btn = document.createElement("button");
    btn.id = "copy-stock-btn";
    btn.innerText = "Salin";

    btn.style.padding = "2px 8px";
    btn.style.fontSize = "12px";
    btn.style.fontFamily = "Poppins, sans-serif";
    btn.style.borderRadius = "4px";
    btn.style.border = "1px solid #4934b2";
    btn.style.background = "#fff";
    btn.style.color = "#4934b2";
    btn.style.cursor = "pointer";

    btn.onmouseenter = () => {
        btn.style.borderColor = "#312375";
        btn.style.color = "#312375";
    };

    btn.onmouseleave = () => {
        btn.style.borderColor = "#4934b2";
        btn.style.color = "#4934b2";
    };

    btn.onclick = () => {
        copyStock();

        btn.innerText = "Tersalin";
        setTimeout(() => {
            btn.innerText = "Salin";
        }, 1200);
    };

    target.appendChild(btn);
}

function copyStock() {
    const rows = document.querySelectorAll(".ware_area_in_shelf_tbody");

    rows.forEach(row => {
        const available = row.querySelector(".available_el");
        const input = row.querySelector("input.ant-input");

        if (available && input) {
            let value = available.innerText.trim();
            value = value.replace(/\./g, "");

            input.value = value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }
    });
}

function isSyncRulePage() {
    return window.location.pathname.includes("/web/inventory/sync/rule/addEditPage.htm");
}

// =======================
// AUTO CHECKLIST STOCK > 0
// =======================
function checklistProduk() {
    const items = document.querySelectorAll(".item_layout");

    items.forEach(item => {
        const stockEl = item.querySelector(".sku_name .pre_init:not(.d_i)");
        if (!stockEl) return;

        const text = stockEl.innerText;
        const match = text.match(/\d+/);
        if (!match) return;

        const stock = parseInt(match[0]);

        if (stock > 0) {
            const checkbox = item.querySelector("input[type='checkbox']");
            if (checkbox && !checkbox.checked) {
                checkbox.click();
            }
        }
    });
}

function getSkuText() {
    return Array.from(document.querySelectorAll(".item_layout"))
        .map(item => {
            const skuEl = item.querySelector(".sku_name pre.pre_init.d_i");
            if (!skuEl) return null;

            return skuEl.innerText
                .replace("Nomor SKU:", "")
                .trim();
        })
        .filter(Boolean)
        .join("\n");
}

async function copyText(text) {
    if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
}

function addButton() {
    const container = document.querySelector(".check_all");
    if (!container) return;

    if (isStockOutPage() && !document.getElementById("btn-check-stock")) {
        const btn = document.createElement("button");
        btn.id = "btn-check-stock";
        btn.innerText = "Checklist Stok > 0";

        btn.style.marginLeft = "10px";
        btn.style.padding = "4px 10px";
        btn.style.background = "#4934b2";
        btn.style.color = "#fff";
        btn.style.border = "none";
        btn.style.borderRadius = "4px";
        btn.style.cursor = "pointer";
        btn.style.fontSize = "12px";
        btn.style.fontFamily = "Poppins, sans-serif";

        btn.onclick = checklistProduk;

        container.appendChild(btn);
    }

    if (!isSyncRulePage()) return;

    if (document.getElementById("btn-copy-sku")) return;

    const btnSku = document.createElement("button");
    btnSku.id = "btn-copy-sku";
    btnSku.innerText = "Salin SKU";

    btnSku.style.marginLeft = "10px";
    btnSku.style.padding = "4px 10px";
    btnSku.style.background = "#fff";
    btnSku.style.color = "#4934b2";
    btnSku.style.border = "1px solid #4934b2";
    btnSku.style.borderRadius = "4px";
    btnSku.style.cursor = "pointer";
    btnSku.style.fontSize = "12px";
    btnSku.style.fontFamily = "Poppins, sans-serif";

    btnSku.onclick = async () => {
        const text = getSkuText();

        if (!text) {
            btnSku.innerText = "SKU Kosong";
            setTimeout(() => {
                btnSku.innerText = "Salin SKU";
            }, 1200);
            return;
        }

        try {
            await copyText(text);
            const count = text.split("\n").length;
            btnSku.innerText = `${count} SKU Tersalin`;
        } catch {
            btnSku.innerText = "Gagal Salin";
        }

        setTimeout(() => {
            btnSku.innerText = "Salin SKU";
        }, 1200);
    };

    container.appendChild(btnSku);
}

// =======================
// OBSERVER (SPA SUPPORT)
// =======================
const observer = new MutationObserver(() => {
    createButton();
    addButton();
});

observer.observe(document.body, {
    childList: true,
    subtree: true
});

// =======================
// INIT
// =======================
createButton();
addButton();

// tunggu elemen checklist muncul
const interval = setInterval(() => {
    const el = document.querySelector(".check_all");
    if (el) {
        addButton();
        clearInterval(interval);
    }
}, 1000);

})();
