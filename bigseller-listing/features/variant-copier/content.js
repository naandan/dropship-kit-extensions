/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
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

    function parseWeightValue(value) {
        if (value === null || value === undefined) return NaN;
        const text = String(value).trim().replace(",", ".");
        const match = text.match(/\d+(?:\.\d+)?/);
        return match ? parseFloat(match[0]) : NaN;
    }

    function formatWeight(value) {
        return String(parseFloat(value.toFixed(4)));
    }

    function convertWeight(value, fromUnit, toUnit) {
        const num = parseWeightValue(value);
        if (isNaN(num)) return "";

        const from = String(fromUnit || "").toLowerCase();
        const to = String(toUnit || "").toLowerCase();
        let result = num;

        if (from === "g" && to === "kg") {
            result = num / 1000;
        } else if (from === "kg" && to === "g") {
            result = num * 1000;
        }

        return formatWeight(result);
    }

    function legacyConvertWeightToKg(value) {
        const num = parseWeightValue(value);
        if (isNaN(num)) return "";
        return formatWeight(num > 100 ? num / 1000 : num);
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

    function getTikTokRowFields(row) {
        const cells = row.querySelectorAll("td");
        const fields = { sku: null, price: null, weight: null, stock: null };

        fields.sku =
            row.querySelector("input.bs_antd_input") ||
            row.querySelector("input.ant-input:not([readonly])") ||
            null;

        fields.price = row.querySelector("input.prefix_ipt") || null;

        for (const td of cells) {
            const suffix = td.querySelector(".ant-input-suffix");
            if (suffix && /kg/i.test(suffix.textContent || "")) {
                fields.weight = td.querySelector("input");
                break;
            }
        }

        if (!fields.weight) {
            fields.weight = row.querySelector(
                'input[placeholder*="kg"], input[placeholder*="berat"], input[placeholder*="Berat"], input[placeholder*="重量"]'
            ) || null;
        }

        const used = new Set(
            [fields.sku, fields.price, fields.weight].filter(Boolean)
        );

        for (const td of cells) {
            const input = td.querySelector("input");
            if (!input || used.has(input)) continue;
            if (input.readOnly || input.hasAttribute("readonly")) continue;
            const autoid = input.getAttribute("autoid") || "";
            if (autoid.indexOf("variation_size_button") === 0) continue;
            const type = (input.getAttribute("type") || "text").toLowerCase();
            if (type === "checkbox" || type === "button" || type === "submit" || type === "hidden") continue;
            fields.stock = input;
            break;
        }

        return fields;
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
                    let weight = row.querySelector('input[autoid^="variation_weight_size_text_"]')?.value || "";
                    if (!weight) {
                        weight = row.querySelector('input[placeholder*="kg"], input[placeholder*="berat"], input[placeholder*="Berat"]')?.value || "";
                    }

                    data[normalize(variant)] = { variant, sku, stock, price, weight, weightUnit: "g" };
                });
            } else {
                const rows = document.querySelectorAll(".bs_new_standard_table tbody tr");
                if (rows.length === 0) {
                    status.textContent = "0 Variasi Di-copy";
                    return;
                }

                rows.forEach(row => {
                    const variant = row.querySelector("td:nth-child(2)")?.innerText?.trim();
                    if (!variant) return;

                    const fields = getTikTokRowFields(row);
                    const sku = fields.sku?.value || "";
                    const price = fields.price?.value || "";
                    const stock = fields.stock?.value || "";
                    const weight = fields.weight?.value || "";

                    data[normalize(variant)] = { variant, sku, stock, price, weight, weightUnit: "kg" };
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
                    if (weightInput && source.weight) {
                        const weightValue = source.weightUnit
                            ? convertWeight(source.weight, source.weightUnit, "g")
                            : String(source.weight);
                        if (weightValue !== "") setValue(weightInput, weightValue);
                    }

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
                    const variant = row.querySelector("td:nth-child(2)")?.innerText?.trim();
                    const source = findExactDataByVariantName(variant, data);
                    if (!source) continue;

                    const fields = getTikTokRowFields(row);

                    if (fields.sku && source.sku) setValue(fields.sku, source.sku);
                    if (fields.price && source.price) setValue(fields.price, source.price);
                    if (fields.stock && source.stock) setValue(fields.stock, source.stock);
                    if (fields.weight && source.weight) {
                        const weightValue = source.weightUnit
                            ? convertWeight(source.weight, source.weightUnit, "kg")
                            : legacyConvertWeightToKg(source.weight);
                        if (weightValue !== "") setValue(fields.weight, weightValue);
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

            const container =
                document.querySelector(".variation_single_body") ||
                document.body;
            if (!container) {
                status.textContent = "Container tidak ditemukan";
                return;
            }

            let added = 0;

            for (let i = 0; i < names.length; i++) {
                const name = names[i];
                status.textContent = `Menambahkan ${i + 1}/${names.length}...`;

                const input = container.querySelector(
                    'input[autoid="add_variation_second_name_text0"], ' +
                    '.com_input_box input.ant-input, ' +
                    'input.bs-new-input__native[maxlength]'
                );
                if (!input) continue;

                const maxlen = parseInt(input.getAttribute("maxlength")) || 50;
                setValue(input, name.slice(0, maxlen));
                await new Promise(r => setTimeout(r, 50));

                const inputWrapper = input.closest(".bs-new-input");
                const addButton = Array.from(
                    inputWrapper?.querySelectorAll("button") || []
                ).find(button => /tambah/i.test(button.textContent || ""));

                if (addButton) {
                    addButton.click();
                } else {
                    dispatchEnter(input);
                }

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

        const PANEL_STORAGE_KEY = "bsvc_panel_state";
        var PL = "#4934b2", PL_LIGHT = "#d4cdf4", PL_DARK = "#312375";

        const style = document.createElement("style");
        style.textContent = [
            "#bsvc-panel {",
            "  position: fixed; top: 120px; right: 20px; width: 175px;",
            "  background: rgba(255,255,255,0.94);",
            "  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);",
            "  border: 1px solid rgba(73,52,178,0.18);",
            "  border-radius: 14px; padding: 14px; z-index: 2147483647;",
            "  box-shadow: 0 10px 40px -8px rgba(0,0,0,0.15), 0 1px 3px rgba(0,0,0,0.04);",
            "  font-family: Poppins, -apple-system, BlinkMacSystemFont, sans-serif;",
            "  overflow: hidden;",
            "  will-change: transform;",
            "  transition: width 0.3s cubic-bezier(0.4,0,0.2,1), right 0.3s ease, border-radius 0.3s ease, padding 0.3s ease;",
            "}",
            "#bsvc-panel.bsvc-collapsed {",
            "  width: 44px; right: 0;",
            "  border-radius: 14px 0 0 14px; padding: 14px 8px;",
            "  border-right: none;",
            "  box-shadow: 0 4px 20px -4px rgba(0,0,0,0.12);",
            "}",
            ".bsvc-header {",
            "  display: flex; align-items: center; justify-content: space-between;",
            "  margin-bottom: 10px; cursor: grab; user-select: none;",
            "}",
            ".bsvc-header:active { cursor: grabbing; }",
            ".bsvc-title {",
            "  font-size: 13px; font-weight: 700; color: " + PL + "; white-space: nowrap;",
            "}",
            ".bsvc-collapsed .bsvc-title {",
            "  writing-mode: vertical-rl; text-orientation: mixed;",
            "  font-size: 11px; letter-spacing: 2px; margin: 0 auto;",
            "}",
            ".bsvc-toggle-btn {",
            "  width: 24px; height: 24px; flex-shrink: 0; padding: 0;",
            "  border: 1px solid rgba(73,52,178,0.15); border-radius: 6px;",
            "  background: transparent; color: " + PL + "; cursor: pointer;",
            "  font-size: 10px; line-height: 1; display: grid; place-items: center;",
            "  transition: all 0.2s;",
            "}",
            ".bsvc-toggle-btn:hover {",
            "  background: #f0edfa; border-color: rgba(73,52,178,0.3);",
            "}",
            ".bsvc-collapsed .bsvc-toggle-btn { transform: rotate(180deg); }",
            ".bsvc-body {",
            "  transition: opacity 0.25s ease, max-height 0.3s ease;",
            "  max-height: 280px; opacity: 1;",
            "}",
            ".bsvc-collapsed .bsvc-body {",
            "  opacity: 0; max-height: 0; overflow: hidden; pointer-events: none;",
            "}",
            ".bsvc-body button {",
            "  width: 100%; height: 34px; margin-bottom: 7px; border: none;",
            "  border-radius: 8px; cursor: pointer; color: #fff;",
            "  font-weight: 600; font-size: 12px; transition: all 0.2s;",
            "  font-family: inherit;",
            "}",
            ".bsvc-btn-primary { background: linear-gradient(135deg, " + PL + ", " + PL_DARK + "); }",
            ".bsvc-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(73,52,178,0.3); }",
            ".bsvc-btn-danger { background: linear-gradient(135deg, #dc2626, #b91c1c); }",
            ".bsvc-btn-danger:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(220,38,38,0.3); }",
            ".bsvc-btn-secondary { background: linear-gradient(135deg, #0891b2, #065f73); }",
            ".bsvc-btn-secondary:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(8,145,178,0.3); }",
            ".bsvc-divider { height: 1px; background: " + PL_LIGHT + "; margin: 7px 0; opacity: 0.5; }",
            ".bsvc-dragging { cursor: grabbing !important; opacity: 0.9; }",
            "#bsvc-status {",
            "  font-size: 11px; text-align: center; color: " + PL_DARK + ";",
            "  font-weight: 600; padding-top: 6px; margin-top: 2px;",
            "  border-top: 1px solid rgba(73,52,178,0.1);",
            "  transition: opacity 0.25s ease, max-height 0.3s ease, padding 0.3s ease;",
            "  max-height: 40px; opacity: 1; overflow: hidden;",
            "}",
            ".bsvc-collapsed #bsvc-status {",
            "  opacity: 0; max-height: 0; padding: 0; border: none; pointer-events: none;",
            "}"
        ].join("\n");
        document.head.appendChild(style);

        const panel = document.createElement("div");
        panel.id = "bsvc-panel";
        panel.innerHTML = [
            '<div class="bsvc-header">',
            '  <span class="bsvc-title">Copier</span>',
            '  <button id="bsvc-toggle-btn" class="bsvc-toggle-btn">&#9664;</button>',
            '</div>',
            '<div class="bsvc-body">',
            '  <button id="bsvc-copy" class="bsvc-btn-primary">Salin Data</button>',
            '  <button id="bsvc-paste" class="bsvc-btn-primary">Tempel Data</button>',
            '  <button id="bsvc-clear" class="bsvc-btn-danger">Bersihkan</button>',
            '  <div class="bsvc-divider"></div>',
            '  <button id="bsvc-copy-names" class="bsvc-btn-secondary">Salin List Variasi</button>',
            '  <button id="bsvc-paste-names" class="bsvc-btn-secondary">Tempel List Variasi</button>',
            '</div>',
            '<div id="bsvc-status">Siap</div>'
        ].join("\n");
        document.body.appendChild(panel);

        status = document.getElementById("bsvc-status");
        document.getElementById("bsvc-copy").onclick = copyData;
        document.getElementById("bsvc-paste").onclick = pasteData;
        document.getElementById("bsvc-clear").onclick = clearData;
        document.getElementById("bsvc-copy-names").onclick = copyVariantNames;
        document.getElementById("bsvc-paste-names").onclick = pasteVariantNames;

        function savePanelState() {
            var state = {
                collapsed: panel.classList.contains("bsvc-collapsed"),
                top: parseInt(panel.style.top) || panel.getBoundingClientRect().top,
                left: panel.style.left ? parseInt(panel.style.left) : null
            };
            chrome.storage.local.set({ [PANEL_STORAGE_KEY]: state });
        }

        var dragStartX, dragStartY, initLeft, initTop;
        var savedLeft, savedTop;
        var isCollapsed = false;

        chrome.storage.local.get(PANEL_STORAGE_KEY, function (result) {
            var savedState = result[PANEL_STORAGE_KEY];
            if (savedState) {
                panel.style.top = savedState.top + "px";
                savedTop = savedState.top;
                if (savedState.left !== null) {
                    panel.style.left = savedState.left + "px";
                    panel.style.right = "";
                    savedLeft = savedState.left;
                } else {
                    panel.style.left = "";
                    savedLeft = panel.getBoundingClientRect().left;
                }
                if (savedState.collapsed) {
                    panel.classList.add("bsvc-collapsed");
                }
            } else {
                var r = panel.getBoundingClientRect();
                savedLeft = r.left;
                savedTop = r.top;
            }
        });

        document.getElementById("bsvc-toggle-btn").addEventListener("click", function () {
            isCollapsed = panel.classList.contains("bsvc-collapsed");
            if (isCollapsed) {
                panel.classList.remove("bsvc-collapsed");
                panel.style.left = savedLeft + "px";
                panel.style.top = savedTop + "px";
                panel.style.right = "";
                isCollapsed = false;
            } else {
                var r = panel.getBoundingClientRect();
                savedLeft = r.left;
                savedTop = r.top;
                panel.style.left = "";
                panel.style.right = "";
                panel.classList.add("bsvc-collapsed");
                isCollapsed = true;
            }
            savePanelState();
        });

        var header = panel.querySelector(".bsvc-header");
        header.addEventListener("mousedown", function (e) {
            if (e.target.closest(".bsvc-toggle-btn")) return;
            isCollapsed = panel.classList.contains("bsvc-collapsed");
            var r = panel.getBoundingClientRect();
            initLeft = r.left;
            initTop = r.top;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            panel.classList.add("bsvc-dragging");
            document.addEventListener("mousemove", onDrag);
            document.addEventListener("mouseup", stopDrag);
        });

        function onDrag(e) {
            var dx = e.clientX - dragStartX;
            var dy = e.clientY - dragStartY;

            if (isCollapsed) {
                panel.style.top = (initTop + dy) + "px";
            } else {
                panel.style.transform = "translate(" + dx + "px, " + dy + "px)";
                panel.style.left = initLeft + "px";
                panel.style.top = initTop + "px";
                panel.style.right = "";
            }
        }

        function stopDrag(e) {
            if (!isCollapsed) {
                var dx = e.clientX - dragStartX;
                var dy = e.clientY - dragStartY;
                var newLeft = initLeft + dx;
                var newTop = initTop + dy;
                panel.style.left = newLeft + "px";
                panel.style.top = newTop + "px";
                panel.style.transform = "";
                savedLeft = newLeft;
                savedTop = newTop;
            } else {
                savedTop = initTop + (e.clientY - dragStartY);
            }
            panel.classList.remove("bsvc-dragging");
            document.removeEventListener("mousemove", onDrag);
            document.removeEventListener("mouseup", stopDrag);
            savePanelState();
        }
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

})();
