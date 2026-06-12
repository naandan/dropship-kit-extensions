// =======================
// COPY STOCK BUTTON
// =======================
function createButton() {
    const target = document.querySelector(".qty_el");
    if (!target) return;

    if (document.getElementById("copy-stock-btn")) return;

    const btn = document.createElement("button");
    btn.id = "copy-stock-btn";
    btn.innerText = "Salin";

    btn.style.padding = "2px 8px";
    btn.style.fontSize = "12px";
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

function addButton() {
    if (document.getElementById("btn-check-stock")) return;

    const container = document.querySelector(".check_all");
    if (!container) return;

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

    btn.onclick = checklistProduk;

    container.appendChild(btn);
}

// =======================
// OBSERVER (SPA SUPPORT)
// =======================
const observer = new MutationObserver(() => {
    createButton();
});

observer.observe(document.body, {
    childList: true,
    subtree: true
});

// =======================
// INIT
// =======================
createButton();

// tunggu elemen checklist muncul
const interval = setInterval(() => {
    const el = document.querySelector(".check_all");
    if (el) {
        addButton();
        clearInterval(interval);
    }
}, 1000);
