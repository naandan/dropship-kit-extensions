/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
(() => {
    if (window.__SVC_EXT__) return;
    window.__SVC_EXT__ = true;

    const STORAGE_KEY = "svc_variant_data";
    let status;

    function getRootContainer() {
        return (
            document.querySelector(".variation-model-table-container") ||
            document.querySelector(".variation-model-table")
        );
    }

    function getFixedLeft() {
        return getRootContainer()?.querySelector(".variation-model-table-fixed-left") || null;
    }

    function getMiddleScroll() {
        return getRootContainer()?.querySelector(".variation-model-table-middle-scroll") || null;
    }

    function getMiddleRows() {
        const middle = getMiddleScroll();
        if (!middle) return [];
        return [
            ...middle.querySelectorAll(".variation-model-table-body .table-cell-wrapper")
        ].filter((row) => row.querySelector("input, textarea"));
    }

    function getFixedRows() {
        const fixed = getFixedLeft();
        if (!fixed) return [];
        return [
            ...fixed.querySelectorAll(".variation-model-table-body .table-cell-wrapper")
        ];
    }

    function getVariantName(rowIndex) {
        const rows = getFixedRows();
        const row = rows[rowIndex];
        if (!row) return "";
        const cell = row.querySelector(".table-cell.first-variation-cell");
        return (cell?.innerText || "").trim();
    }

    function getFieldInput(row, prefix) {
        if (!row) return null;
        const holder = row.querySelector(
            `[data-product-edit-field-unique-id^="${prefix}_"]`
        );
        if (!holder) return null;
        return holder.querySelector("input, textarea");
    }

    function normalize(text) {
        return String(text || "")
            .toLowerCase()
            .replace(/\s+/g, "")
            .replace(/[-_/|·•]/g, "")
            .trim();
    }

    function findDataByVariantName(targetName, savedData) {
        if (!targetName || !savedData) return null;
        return savedData[normalize(targetName)] || null;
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
                input.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
                "value"
            )?.set;

            if (setter) {
                setter.call(input, String(value ?? ""));
            } else {
                input.value = String(value ?? "");
            }

            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.dispatchEvent(new Event("change", { bubbles: true }));
            input.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
            input.dispatchEvent(new Event("blur", { bubbles: true }));
        } catch (e) {
            console.warn("Gagal set nilai input:", e);
        }
    }

    async function copyData() {
        if (!checkStorage()) return;

        const data = {};
        const rows = getMiddleRows();
        if (rows.length === 0) {
            status.textContent = "0 Variasi Di-copy";
            return;
        }

        rows.forEach((row, index) => {
            const variant = getVariantName(index);
            if (!variant) return;

            const sku = getFieldValue(row, "skuModel");
            const price = getFieldValue(row, "priceModel");
            const stock = getFieldValue(row, "stockModel");
            const weight = getFieldValue(row, "weightModel");
            const width = getFieldValue(row, "dimensionModel.width");
            const length = getFieldValue(row, "dimensionModel.length");
            const height = getFieldValue(row, "dimensionModel.height");

            data[normalize(variant)] = { variant, sku, price, stock, weight, width, length, height };
        });

        const count = Object.keys(data).length;
        if (count > 0) {
            await chrome.storage.local.set({ [STORAGE_KEY]: data });
            status.textContent = `${count} Variasi Di-copy`;
        } else {
            status.textContent = "0 Variasi Di-copy";
        }
    }

    function getFieldValue(row, field) {
        const input = getFieldInput(row, field);
        return input?.value || "";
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

            const rows = getMiddleRows();
            if (rows.length === 0) {
                status.textContent = "Tabel tidak ditemukan";
                return;
            }

            let updated = 0;

            for (let index = 0; index < rows.length; index++) {
                const row = rows[index];
                const variant = getVariantName(index);
                const source = findDataByVariantName(variant, data);
                if (!source) continue;

                const fields = ["sku", "price", "stock", "weight", "width", "length", "height"];
                let touched = false;

                for (const key of fields) {
                    if (!source[key]) continue;
                    const input = getFieldInput(row, fieldKeyToModel(key));
                    if (input) {
                        setValue(input, source[key]);
                        touched = true;
                    }
                }

                if (touched) updated++;
                await new Promise((r) => setTimeout(r, 40));
            }

            status.textContent = updated > 0 ? `${updated} Di-tempel` : "0 Di-tempel (Beda nama)";
        } catch (err) {
            console.error("Paste Error Handled: ", err);
            status.textContent = "Gagal tempel data";
        }
    }

    function fieldKeyToModel(key) {
        const map = {
            sku: "skuModel",
            price: "priceModel",
            stock: "stockModel",
            weight: "weightModel",
            width: "dimensionModel.width",
            length: "dimensionModel.length",
            height: "dimensionModel.height"
        };
        return map[key];
    }

    async function clearData() {
        if (!checkStorage()) return;
        try {
            await chrome.storage.local.remove([STORAGE_KEY]);
            status.textContent = "Data bersih";
        } catch (err) {
            status.textContent = "Gagal bersihkan";
        }
    }

    function buildPanel() {
        if (document.getElementById("svc-panel")) return;

        const PL = "#ee4d2d", PL_LIGHT = "#fde2db", PL_DARK = "#c63918";

        const style = document.createElement("style");
        style.textContent = [
            "#svc-panel {",
            "  position: fixed; top: 120px; right: 20px; width: 175px;",
            "  background: rgba(255,255,255,0.94);",
            "  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);",
            "  border: 1px solid rgba(238,77,45,0.18);",
            "  border-radius: 14px; padding: 14px; z-index: 2147483647;",
            "  box-shadow: 0 10px 40px -8px rgba(0,0,0,0.15), 0 1px 3px rgba(0,0,0,0.04);",
            "  font-family: Poppins, -apple-system, BlinkMacSystemFont, sans-serif;",
            "  overflow: hidden;",
            "  will-change: transform;",
            "  transition: width 0.3s cubic-bezier(0.4,0,0.2,1), right 0.3s ease, border-radius 0.3s ease, padding 0.3s ease;",
            "}",
            "#svc-panel.svc-collapsed {",
            "  width: 44px; right: 0;",
            "  border-radius: 14px 0 0 14px; padding: 14px 8px;",
            "  border-right: none;",
            "  box-shadow: 0 4px 20px -4px rgba(0,0,0,0.12);",
            "}",
            ".svc-header {",
            "  display: flex; align-items: center; justify-content: space-between;",
            "  margin-bottom: 10px; cursor: grab; user-select: none;",
            "}",
            ".svc-header:active { cursor: grabbing; }",
            ".svc-title {",
            "  font-size: 13px; font-weight: 700; color: " + PL + "; white-space: nowrap;",
            "}",
            ".svc-collapsed .svc-title {",
            "  writing-mode: vertical-rl; text-orientation: mixed;",
            "  font-size: 11px; letter-spacing: 2px; margin: 0 auto;",
            "}",
            ".svc-toggle-btn {",
            "  width: 24px; height: 24px; flex-shrink: 0; padding: 0;",
            "  border: 1px solid rgba(238,77,45,0.15); border-radius: 6px;",
            "  background: transparent; color: " + PL + "; cursor: pointer;",
            "  font-size: 10px; line-height: 1; display: grid; place-items: center;",
            "  transition: all 0.2s;",
            "}",
            ".svc-toggle-btn:hover {",
            "  background: #fdf3f0; border-color: rgba(238,77,45,0.3);",
            "}",
            ".svc-collapsed .svc-toggle-btn { transform: rotate(180deg); }",
            ".svc-body {",
            "  transition: opacity 0.25s ease, max-height 0.3s ease;",
            "  max-height: 200px; opacity: 1;",
            "}",
            ".svc-collapsed .svc-body {",
            "  opacity: 0; max-height: 0; overflow: hidden; pointer-events: none;",
            "}",
            ".svc-body button {",
            "  width: 100%; height: 34px; margin-bottom: 7px; border: none;",
            "  border-radius: 8px; cursor: pointer; color: #fff;",
            "  font-weight: 600; font-size: 12px; transition: all 0.2s;",
            "  font-family: inherit;",
            "}",
            ".svc-btn-primary { background: linear-gradient(135deg, " + PL + ", " + PL_DARK + "); }",
            ".svc-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(238,77,45,0.3); }",
            ".svc-btn-danger { background: linear-gradient(135deg, #dc2626, #b91c1c); }",
            ".svc-btn-danger:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(220,38,38,0.3); }",
            ".svc-divider { height: 1px; background: " + PL_LIGHT + "; margin: 7px 0; opacity: 0.5; }",
            ".svc-dragging { cursor: grabbing !important; opacity: 0.9; }",
            "#svc-status {",
            "  font-size: 11px; text-align: center; color: " + PL_DARK + ";",
            "  font-weight: 600; padding-top: 6px; margin-top: 2px;",
            "  border-top: 1px solid rgba(238,77,45,0.1);",
            "  transition: opacity 0.25s ease, max-height 0.3s ease, padding 0.3s ease;",
            "  max-height: 40px; opacity: 1; overflow: hidden;",
            "}",
            ".svc-collapsed #svc-status {",
            "  opacity: 0; max-height: 0; padding: 0; border: none; pointer-events: none;",
            "}"
        ].join("\n");
        document.head.appendChild(style);

        const panel = document.createElement("div");
        panel.id = "svc-panel";
        panel.innerHTML = [
            '<div class="svc-header">',
            '  <span class="svc-title">Copier</span>',
            '  <button id="svc-toggle-btn" class="svc-toggle-btn">&#9664;</button>',
            '</div>',
            '<div class="svc-body">',
            '  <button id="svc-copy" class="svc-btn-primary">Salin Data</button>',
            '  <button id="svc-paste" class="svc-btn-primary">Tempel Data</button>',
            '  <button id="svc-clear" class="svc-btn-danger">Bersihkan</button>',
            '</div>',
            '<div id="svc-status">Siap</div>'
        ].join("\n");
        document.body.appendChild(panel);

        status = document.getElementById("svc-status");
        document.getElementById("svc-copy").onclick = copyData;
        document.getElementById("svc-paste").onclick = pasteData;
        document.getElementById("svc-clear").onclick = clearData;

        const PANEL_STORAGE_KEY = "svc_panel_state";

        function savePanelState() {
            const state = {
                collapsed: panel.classList.contains("svc-collapsed"),
                top: parseInt(panel.style.top) || panel.getBoundingClientRect().top,
                left: panel.style.left ? parseInt(panel.style.left) : null
            };
            chrome.storage.local.set({ [PANEL_STORAGE_KEY]: state });
        }

        let dragStartX, dragStartY, initLeft, initTop;
        let savedLeft, savedTop;
        let isCollapsed = false;

        chrome.storage.local.get(PANEL_STORAGE_KEY, function (result) {
            const savedState = result[PANEL_STORAGE_KEY];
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
                    panel.classList.add("svc-collapsed");
                }
            } else {
                const r = panel.getBoundingClientRect();
                savedLeft = r.left;
                savedTop = r.top;
            }
        });

        document.getElementById("svc-toggle-btn").addEventListener("click", function () {
            isCollapsed = panel.classList.contains("svc-collapsed");
            if (isCollapsed) {
                panel.classList.remove("svc-collapsed");
                panel.style.left = savedLeft + "px";
                panel.style.top = savedTop + "px";
                panel.style.right = "";
                isCollapsed = false;
            } else {
                const r = panel.getBoundingClientRect();
                savedLeft = r.left;
                savedTop = r.top;
                panel.style.left = "";
                panel.style.right = "";
                panel.classList.add("svc-collapsed");
                isCollapsed = true;
            }
            savePanelState();
        });

        const header = panel.querySelector(".svc-header");
        header.addEventListener("mousedown", function (e) {
            if (e.target.closest(".svc-toggle-btn")) return;
            isCollapsed = panel.classList.contains("svc-collapsed");
            const r = panel.getBoundingClientRect();
            initLeft = r.left;
            initTop = r.top;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            panel.classList.add("svc-dragging");
            document.addEventListener("mousemove", onDrag);
            document.addEventListener("mouseup", stopDrag);
        });

        function onDrag(e) {
            const dx = e.clientX - dragStartX;
            const dy = e.clientY - dragStartY;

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
                const dx = e.clientX - dragStartX;
                const dy = e.clientY - dragStartY;
                const newLeft = initLeft + dx;
                const newTop = initTop + dy;
                panel.style.left = newLeft + "px";
                panel.style.top = newTop + "px";
                panel.style.transform = "";
                savedLeft = newLeft;
                savedTop = newTop;
            } else {
                savedTop = initTop + (e.clientY - dragStartY);
            }
            panel.classList.remove("svc-dragging");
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
