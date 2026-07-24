(() => {
    if (window.__BS_VC_EXT__) return;
    window.__BS_VC_EXT__ = true;

    const STORAGE_KEY = "bs_variant_data";
    const STORAGE_KEY_NAMES = "bs_variant_names";
    let status;

    function normalize(text) {
        return String(text || "")
            .toLowerCase()
            .replace(/\s+/g, "")
            .replace(/[-_/|·•]/g, "")
            .trim();
    }

    function findExactDataByVariantName(targetName, savedData) {
        if (!targetName || !savedData) return null;
        const normTarget = normalize(targetName);
        return savedData[normTarget] || null;
    }

    function dispatchEnter(el) {
        const opts = {
            key: "Enter", keyCode: 13, which: 13,
            code: "Enter", bubbles: true, cancelable: true
        };
        el.dispatchEvent(new KeyboardEvent("keydown", opts));
        el.dispatchEvent(new KeyboardEvent("keypress", opts));
        el.dispatchEvent(new KeyboardEvent("keyup", opts));
    }

    function checkStorage() {
        if (!chrome?.storage?.local) {
            status.textContent = "Refresh halaman!";
            return false;
        }
        return true;
    }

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

    async function copyData() {
        if (!checkStorage()) return;

        const data = {};
        const isShopee = window.location.href.includes("/shopee/");

        try {
            if (isShopee) {
                const rows = document.querySelectorAll("tr.vxe-body--row");
                if (rows.length === 0) {
                    status.textContent = "0 Variasi Di-copy";
                    return;
                }

                rows.forEach(row => {
                    const variant = row.querySelector("td:nth-child(2)")?.innerText?.trim();
                    if (!variant) return;

                    const sku = row.querySelector('input[autoid^="variation_sku_text_"]')?.value || "";
                    const stock = row.querySelector('input[autoid^="variation_stock_text_"]')?.value || "";
                    const price = row.querySelector('input[autoid^="variation_price_text_"]')?.value || "";
                    const weight = row.querySelector('input[autoid^="variation_weight_size_text_"]')?.value || "";

                    data[normalize(variant)] = { variant, sku, stock, price, weight };
                });
            } else {
                const rows = document.querySelectorAll(".bs_new_standard_table tbody tr");
                if (rows.length === 0) {
                    status.textContent = "0 Variasi Di-copy";
                    return;
                }

                rows.forEach(row => {
                    const tds = row.querySelectorAll("td");
                    if (tds.length < 5) return;

                    const variant = tds[1]?.innerText?.trim();
                    if (!variant) return;

                    const sku = row.querySelector("input.ant-input")?.value || "";
                    const price = row.querySelector("input.prefix_ipt")?.value || "";
                    const stock = tds[6]?.querySelector("input")?.value || "";
                    const weight = tds[5]?.querySelector("input.ant-input")?.value || "";

                    data[normalize(variant)] = { variant, sku, stock, price, weight };
                });
            }

            const count = Object.keys(data).length;
            if (count > 0) {
                await chrome.storage.local.set({ [STORAGE_KEY]: data });
                status.textContent = `${count} Variasi Di-copy`;
            } else {
                status.textContent = "0 Variasi Di-copy";
            }
        } catch (err) {
            console.error("Copy Error Handled: ", err);
            status.textContent = "0 Variasi Di-copy";
        }
    }

    async function copyVariantNames() {
        if (!checkStorage()) return;

        const names = [];
        const isShopee = location.href.includes("/shopee/");

        if (isShopee) {
            document.querySelectorAll('span[autoid^="variation_second_name_text_"]').forEach(el => {
                const text = (el.textContent || "").trim();
                if (text) names.push(text);
            });
        } else {
            document.querySelectorAll(".area_body.variation_single_items .custom_box_style > span").forEach(el => {
                if (el.classList.contains("ant-checkbox-wrapper")) return;
                const text = (el.textContent || "").trim();
                if (text) names.push(text);
            });
        }

        if (names.length === 0) {
            status.textContent = "0 Nama Tersalin";
            return;
        }

        try {
            await chrome.storage.local.set({ [STORAGE_KEY_NAMES]: names });
            status.textContent = `${names.length} Nama Tersalin`;
        } catch (err) {
            console.error("Copy Names Error: ", err);
            status.textContent = "Gagal salin nama";
        }
    }

    async function pasteData() {
        if (!checkStorage()) return;

        try {
            const result = await chrome.storage.local.get(STORAGE_KEY);
            const data = result ? result[STORAGE_KEY] : null;

            if (!data || Object.keys(data).length === 0) {
                status.textContent = "Tidak ada data";
                return;
            }

            let updated = 0;
            const isShopee = window.location.href.includes("/shopee/");

            if (isShopee) {
                const rows = document.querySelectorAll("tr.vxe-body--row");
                if (rows.length === 0) {
                    status.textContent = "Tabel tidak ditemukan";
                    return;
                }

                for (const row of rows) {
                    const variant = row.querySelector("td:nth-child(2)")?.innerText?.trim();
                    const source = findExactDataByVariantName(variant, data);
                    if (!source) continue;

                    const skuInput = row.querySelector('input[autoid^="variation_sku_text_"]');
                    const stockInput = row.querySelector('input[autoid^="variation_stock_text_"]');
                    const priceInput = row.querySelector('input[autoid^="variation_price_text_"]');
                    const weightInput = row.querySelector('input[autoid^="variation_weight_size_text_"]');

                    if (skuInput && source.sku) setValue(skuInput, source.sku);
                    if (priceInput && source.price) setValue(priceInput, source.price);
                    if (stockInput && source.stock) setValue(stockInput, source.stock);
                    if (weightInput && source.weight) setValue(weightInput, source.weight);

                    updated++;
                    await new Promise(r => setTimeout(r, 60));
                }
            } else {
                const rows = document.querySelectorAll(".bs_new_standard_table tbody tr");
                if (rows.length === 0) {
                    status.textContent = "Tabel tidak ditemukan";
                    return;
                }

                for (const row of rows) {
                    const tds = row.querySelectorAll("td");
                    if (tds.length < 5) continue;

                    const variant = tds[1]?.innerText?.trim();
                    const source = findExactDataByVariantName(variant, data);
                    if (!source) continue;

                    const skuInput = row.querySelector("input.ant-input");
                    const priceInput = row.querySelector("input.prefix_ipt");
                    const stockInput = tds[6]?.querySelector("input");
                    const weightInput = tds[5]?.querySelector("input.ant-input");

                    if (skuInput && source.sku) setValue(skuInput, source.sku);
                    if (priceInput && source.price) setValue(priceInput, source.price);
                    if (stockInput && source.stock) setValue(stockInput, source.stock);
                    if (weightInput && source.weight) {
                        let weightVal = parseFloat(source.weight);
                        if (!isNaN(weightVal) && weightVal > 100) {
                            weightVal = weightVal / 1000;
                        }
                        setValue(weightInput, weightVal.toString());
                    }

                    updated++;
                    await new Promise(r => setTimeout(r, 60));
                }
            }

            status.textContent = updated > 0 ? `${updated} Di-tempel` : "0 Di-tempel (Beda nama)";
        } catch (err) {
            console.error("Paste Error Handled: ", err);
            status.textContent = "Gagal tempel data";
        }
    }

    async function pasteVariantNames() {
        if (!checkStorage()) return;

        try {
            const result = await chrome.storage.local.get(STORAGE_KEY_NAMES);
            const names = result ? result[STORAGE_KEY_NAMES] : null;

            if (!names || names.length === 0) {
                status.textContent = "Tidak ada nama";
                return;
            }

            const container = document.querySelector(".variation_single_body");
            if (!container) {
                status.textContent = "Container tidak ditemukan";
                return;
            }

            let added = 0;

            for (let i = 0; i < names.length; i++) {
                const name = names[i];
                status.textContent = `Menambahkan ${i + 1}/${names.length}...`;

                const input = container.querySelector(
                    'input[autoid="add_variation_second_name_text0"], .com_input_box input.ant-input'
                );
                if (!input) continue;

                const maxlen = parseInt(input.getAttribute("maxlength")) || 20;
                setValue(input, name.slice(0, maxlen));
                await new Promise(r => setTimeout(r, 50));
                dispatchEnter(input);

                added++;
                await new Promise(r => setTimeout(r, 300));
            }

            status.textContent = added > 0 ? `${added} Ditambahkan` : "Gagal tambah";
        } catch (err) {
            console.error("Paste Names Error: ", err);
            status.textContent = "Gagal tempel nama";
        }
    }

    async function clearData() {
        if (!checkStorage()) return;

        try {
            await chrome.storage.local.remove([STORAGE_KEY, STORAGE_KEY_NAMES]);
            status.textContent = "Data bersih";
        } catch (err) {
            status.textContent = "Gagal bersihkan";
        }
    }

    function buildPanel() {
        if (document.getElementById("bsvc-panel")) return;

        const panel = document.createElement("div");
        panel.id = "bsvc-panel";
        panel.innerHTML = `
            <div class="bsvc-title">Variant Copier</div>
            <button id="bsvc-copy" class="bsvc-btn-primary">Salin Data</button>
            <button id="bsvc-paste" class="bsvc-btn-primary">Tempel Data</button>
            <button id="bsvc-clear" class="bsvc-btn-danger">Bersihkan</button>
            <div class="bsvc-divider"></div>
            <button id="bsvc-copy-names" class="bsvc-btn-secondary">Salin List Variasi</button>
            <button id="bsvc-paste-names" class="bsvc-btn-secondary">Tempel List Variasi</button>
            <div id="bsvc-status">Siap</div>
        `;
        document.body.appendChild(panel);

        const style = document.createElement("style");
        style.textContent = `
            #bsvc-panel {
                position: fixed;
                top: 120px;
                right: 20px;
                width: 170px;
                background: #ffffff;
                border: 2px solid #4934b2;
                border-radius: 8px;
                padding: 12px;
                z-index: 2147483647;
                box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1);
                font-family: -apple-system, BlinkMacSystemFont, sans-serif;
            }
            .bsvc-title {
                font-size: 13px;
                font-weight: 700;
                margin-bottom: 12px;
                text-align: center;
                color: #4934b2;
                cursor: grab;
                user-select: none;
            }
            #bsvc-panel button {
                width: 100%;
                height: 34px;
                margin-bottom: 8px;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                color: #ffffff;
                font-weight: 600;
                font-size: 12px;
                transition: all 0.2s ease-in-out;
            }
            .bsvc-btn-primary { background: #4934b2; }
            .bsvc-btn-primary:hover { background: #312375; transform: translateY(-1px); }
            .bsvc-btn-danger { background: #dc2626; margin-bottom: 4px !important; }
            .bsvc-btn-danger:hover { background: #b91c1c; transform: translateY(-1px); }
            .bsvc-btn-secondary { background: #0891b2; }
            .bsvc-btn-secondary:hover { background: #065f73; transform: translateY(-1px); }
            .bsvc-divider { height: 1px; background: #d4cdf4; margin: 8px 0; }
            .bsvc-dragging { cursor: grabbing !important; opacity: 0.9; }
            #bsvc-status {
                font-size: 11px;
                text-align: center;
                color: #4934b2;
                margin-top: 6px;
                font-weight: bold;
                padding-top: 4px;
                border-top: 1px dashed #d4cdf4;
            }
        `;
        document.head.appendChild(style);

        status = document.getElementById("bsvc-status");
        document.getElementById("bsvc-copy").onclick = copyData;
        document.getElementById("bsvc-paste").onclick = pasteData;
        document.getElementById("bsvc-clear").onclick = clearData;
        document.getElementById("bsvc-copy-names").onclick = copyVariantNames;
        document.getElementById("bsvc-paste-names").onclick = pasteVariantNames;

        let dragStartX, dragStartY, panelLeft, panelTop;
        const title = panel.querySelector(".bsvc-title");
        title.addEventListener("mousedown", (e) => {
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            panelLeft = panel.offsetLeft;
            panelTop = panel.offsetTop;
            panel.classList.add("bsvc-dragging");
            document.addEventListener("mousemove", onDrag);
            document.addEventListener("mouseup", stopDrag);
        });

        function onDrag(e) {
            panel.style.left = `${panelLeft + e.clientX - dragStartX}px`;
            panel.style.top = `${panelTop + e.clientY - dragStartY}px`;
            panel.style.right = "auto";
        }

        function stopDrag() {
            panel.classList.remove("bsvc-dragging");
            document.removeEventListener("mousemove", onDrag);
            document.removeEventListener("mouseup", stopDrag);
        }

        console.log("Variant Copier Loaded.");
    }

    const observer = new MutationObserver(() => {
        buildPanel();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    buildPanel();
})();
