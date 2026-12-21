/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
(() => {
    if (window.__SVC_EXT__) return;
    window.__SVC_EXT__ = true;

    const STORAGE_KEY = "svc_variant_data";
    const STORAGE_KEY_NAMES = "svc_variant_names";
    const STORAGE_KEY_ROOM = "svc_room_config";
    // Kosongkan kalau URL worker diisi manual lewat panel. Bisa juga diisi
    // default, misal "https://dropship-room-sync.xxx.workers.dev".
    const DEFAULT_ROOM_BASE_URL = "";
    let status;
    let roomUrlInput = null;
    let roomCodeInput = null;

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

    function isExtensionContextInvalidated(error) {
        const message = error instanceof Error ? error.message : String(error || "");
        return /Extension context invalidated/i.test(message);
    }

    function checkStorage() {
        if (!chrome?.runtime?.id || !chrome?.storage?.local) {
            status.textContent = "Refresh halaman!";
            return false;
        }
        return true;
    }

    function setValue(input, value) {
        if (!input) return;
        try {
            const setter = Object.getOwnPropertyDescriptor(
                input.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
                "value"
            )?.set;

            if (setter) {
                setter.call(input, String(value ?? ""));
            } else {
                input.value = String(value ?? "");
            }

            // Jangan focus/blur per field: validasi dimensi Shopee berjalan saat
            // blur, jadi kalau tiap kolom di-blur saat kolom lain masih kosong
            // muncul peringatan "Lebar tidak sah".
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
        } catch (e) {
            console.warn("Gagal set nilai input:", e);
        }
    }

    function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    function cleanElementText(el) {
        if (!el) return "";
        const clone = el.cloneNode(true);
        clone
            .querySelectorAll(
                "img, svg, button, input, textarea, .image-manager-wrapper, .shopee-image-manager, .eds-popover, .eds-popper, .eds-modal, .resize-triggers"
            )
            .forEach((node) => node.remove());
        return String(clone.innerText || clone.textContent || "")
            .replace(/\s+/g, " ")
            .replace(/<!---->/g, "")
            .trim();
    }

    function getVariationHeaderInfo() {
        const fixed = getFixedLeft() || getRootContainer();
        if (!fixed) return [];
        const header = fixed.querySelector(".variation-model-table-header");
        if (!header) return [];

        return [...header.querySelectorAll(".table-cell.table-header")]
            .map((cell, index) => ({
                index,
                name: cleanElementText(cell) || `Variasi ${index + 1}`,
                rect: cell.getBoundingClientRect()
            }))
            .filter((item) => item.name && item.rect.width > 0 && item.rect.height > 0);
    }

    function getFixedBodyTextCells() {
        const fixed = getFixedLeft();
        const body = fixed?.querySelector(".variation-model-table-body");
        if (!body) return [];

        return [...body.querySelectorAll(".table-cell")]
            .filter((cell) => {
                if (cell.classList.contains("table-header")) return false;
                const text = cleanElementText(cell);
                const rect = cell.getBoundingClientRect();
                return text && rect.width > 0 && rect.height > 0;
            })
            .map((cell) => ({
                el: cell,
                text: cleanElementText(cell),
                rect: cell.getBoundingClientRect()
            }));
    }

    function getTableCellOverlap(a, b) {
        const left = Math.max(a.left, b.left);
        const right = Math.min(a.right, b.right);
        return Math.max(0, right - left);
    }

    function getTableCellValueForRow(rowRect, headerRect, cells) {
        const y = rowRect.top + rowRect.height / 2;
        const candidates = cells
            .map((cell) => {
                const overlap = getTableCellOverlap(headerRect, cell.rect);
                const yInside = y >= cell.rect.top - 2 && y <= cell.rect.bottom + 2;
                return {
                    ...cell,
                    overlap,
                    yInside,
                    score:
                        (yInside ? 10000 : 0) +
                        overlap -
                        Math.abs(cell.rect.top + cell.rect.height / 2 - y)
                };
            })
            .filter((cell) => cell.overlap > 8 && cell.yInside)
            .sort((a, b) => b.score - a.score);
        return candidates[0]?.text || "";
    }

    function getVariationGroupsFromTable() {
        const headers = getVariationHeaderInfo();
        if (!headers.length) return [];

        const rows = getMiddleRows();
        const cells = getFixedBodyTextCells();
        if (!rows.length || !cells.length) return [];

        const groups = headers.map((header) => ({
            name: header.name,
            options: []
        }));

        rows.forEach((row) => {
            const rect = row.getBoundingClientRect();
            if (!rect.width && !rect.height) return;
            headers.forEach((header, index) => {
                const value = getTableCellValueForRow(rect, header.rect, cells);
                if (value && !groups[index].options.includes(value)) {
                    groups[index].options.push(value);
                }
            });
        });

        return groups.filter((group) => group.name && group.options.length);
    }

    function getTableRowInfos() {
        const headers = getVariationHeaderInfo();
        const cells = getFixedBodyTextCells();
        const rows = getMiddleRows();

        return rows.map((row, index) => {
            const rect = row.getBoundingClientRect();
            const variations = {};
            headers.forEach((header) => {
                const value = getTableCellValueForRow(rect, header.rect, cells);
                if (value) variations[header.name] = value;
            });

            const values = Object.values(variations).filter(Boolean);
            const oldName = getVariantName(index);
            const variantName = values.length ? values.join(", ") : oldName;
            return {
                row,
                index,
                variations,
                variantName,
                oldName
            };
        });
    }

    function normalizeVariationText(value) {
        return String(value || "")
            .toLowerCase()
            .replace(/\s+/g, "")
            .replace(/[-_/|·•,]/g, "")
            .trim();
    }

    function normalizeSavedVariationGroups(saved) {
        // Hanya dukung 1 grup variasi supaya alur salin/tempel tetap sederhana.
        let rawOptions = [];
        let groupName = "Variasi";

        if (Array.isArray(saved?.options)) {
            rawOptions = saved.options;
            groupName = String(saved.groupName || groupName).trim() || groupName;
        } else if (Array.isArray(saved?.groups) && saved.groups.length) {
            const first = saved.groups[0];
            groupName = String(first?.name || groupName).trim() || groupName;
            rawOptions = Array.isArray(first?.options) ? first.options : [];
        }

        const seen = new Set();
        const options = [];
        rawOptions.forEach((option) => {
            const value = String(option || "").trim();
            const key = normalizeVariationText(value);
            if (!value || !key || seen.has(key)) return;
            seen.add(key);
            options.push(value);
        });

        return options.length ? [{ name: groupName, options }] : [];
    }

    function isValidSavedVariantList(saved) {
        if (!saved || typeof saved !== "object") return false;
        if (Array.isArray(saved.options) && saved.options.length > 0) return true;
        return (
            Array.isArray(saved.groups) &&
            saved.groups.some(
                (group) => Array.isArray(group?.options) && group.options.length > 0
            )
        );
    }

    function normalizeDataMatch(value) {
        return String(value || "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");
    }

    function getExistingTableOptionsMap() {
        const map = new Map();
        getVariationGroupsFromTable().forEach((group) => {
            const key = normalizeVariationText(group.name);
            if (!key) return;
            const set = map.get(key) || new Set();
            group.options.forEach((option) => set.add(normalizeVariationText(option)));
            map.set(key, set);
        });
        return map;
    }

    function getExistingTableOptions(groupName) {
        const map = getExistingTableOptionsMap();
        return map.get(normalizeVariationText(groupName)) || new Set();
    }

    function isEditableVariationInput(input) {
        if (!input || input.tagName !== "INPUT") return false;
        const type = String(input.getAttribute("type") || "text").toLowerCase();
        if (type !== "text" && type !== "") return false;
        if (input.readOnly || input.disabled) return false;
        if (input.closest(".variation-model-table-container, .variation-model-table")) return false;
        const fieldId = input.getAttribute("data-product-edit-field-unique-id") || "";
        if (/^(skuModel|priceModel|stockModel|weightModel|dimensionModel)/.test(fieldId)) return false;
        const rect = input.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        return true;
    }

    function getVariationInputDescriptor(input) {
        const label = input.closest("label");
        const parts = [
            input.getAttribute("placeholder"),
            input.getAttribute("aria-label"),
            input.getAttribute("autoid"),
            input.getAttribute("name"),
            input.getAttribute("id"),
            input.getAttribute("data-testid"),
            input.getAttribute("class"),
            input.getAttribute("data-product-edit-field-unique-id"),
            label ? label.textContent : ""
        ];
        return String(parts.filter(Boolean).join(" ")).toLowerCase();
    }

    function containerContainsOptionExactly(container, option) {
        if (!container) return false;
        const target = normalizeVariationText(option);
        if (!target) return false;

        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                const parent = node.parentElement;
                if (!parent) return NodeFilter.FILTER_REJECT;
                if (parent.closest("script, style, textarea, select, option")) {
                    return NodeFilter.FILTER_REJECT;
                }
                if (parent.closest("input")) return NodeFilter.FILTER_REJECT;
                return String(node.nodeValue || "").trim()
                    ? NodeFilter.FILTER_ACCEPT
                    : NodeFilter.FILTER_REJECT;
            }
        });
        let textNode;
        while ((textNode = walker.nextNode())) {
            if (normalizeVariationText(textNode.nodeValue) === target) return true;
        }
        return false;
    }

    function getVariationContainerText(node) {
        let text = String(node.innerText || node.textContent || "");
        if (node.querySelectorAll) {
            node.querySelectorAll("input, textarea, select").forEach((el) => {
                const value = String(el.value || "").trim();
                if (value) text += " " + value;
                const placeholder = el.getAttribute("placeholder");
                if (placeholder) text += " " + placeholder;
                const aria = el.getAttribute("aria-label");
                if (aria) text += " " + aria;
            });
        }
        return text;
    }

    function collectCandidateVariationInputs() {
        const inputs = new Set();
        const selectors = [
            'input[placeholder*="pilihan" i]',
            'input[placeholder*="opsi" i]',
            'input[placeholder*="option" i]',
            'input[placeholder*="variasi" i]',
            'input[placeholder*="variation" i]',
            'input[placeholder*="tambah" i]',
            'input[aria-label*="variasi" i]',
            'input[aria-label*="variation" i]',
            'input[autoid*="variation" i]',
            'input[name*="variation" i]',
            '[class*="variation" i] input',
            '[class*="variasi" i] input',
            '[data-testid*="variation" i] input'
        ];

        selectors.forEach((selector) => {
            try {
                document.querySelectorAll(selector).forEach((input) => {
                    if (isEditableVariationInput(input)) inputs.add(input);
                });
            } catch (_) {
                // Selector tidak didukung browser lama.
            }
        });

        // Fallback: cari input yang dekat teks "Variasi"/"Variation".
        try {
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
                acceptNode(node) {
                    const text = String(node.nodeValue || "").trim();
                    if (!text || text.length > 40) return NodeFilter.FILTER_REJECT;
                    if (!/variasi|variation/i.test(text)) return NodeFilter.FILTER_REJECT;
                    const parent = node.parentElement;
                    if (!parent) return NodeFilter.FILTER_REJECT;
                    if (parent.closest(".variation-model-table-container, .variation-model-table")) {
                        return NodeFilter.FILTER_REJECT;
                    }
                    return NodeFilter.FILTER_ACCEPT;
                }
            });
            let textNode;
            let checked = 0;
            while ((textNode = walker.nextNode()) && checked < 80) {
                checked++;
                let scope = textNode.parentElement;
                for (let depth = 0; scope && depth < 4; depth++, scope = scope.parentElement) {
                    if (scope === document.body) break;
                    scope.querySelectorAll("input").forEach((input) => {
                        if (isEditableVariationInput(input)) inputs.add(input);
                    });
                }
            }
        } catch (_) {
            // Abaikan fallback tree walker.
        }

        return [...inputs];
    }

    function isGroupNameInput(input, groups) {
        const descriptor = getVariationInputDescriptor(input);
        const strongOption = /(pilihan|opsi|option|nilai|value|tambah|add|item)/i.test(descriptor);
        if (
            !strongOption &&
            /(nama\s+variasi|variation\s*name|variation_name|variationname|nama_variasi)/i.test(descriptor)
        ) {
            return true;
        }
        const value = normalizeVariationText(input.value);
        if (!value || strongOption) return false;
        return groups.some((group) => normalizeVariationText(group.name) === value);
    }

    function getOptionInputsInScope(scope, groups) {
        if (!scope || !scope.isConnected) return [];
        return [...scope.querySelectorAll("input")]
            .filter(isEditableVariationInput)
            .filter((input) => !isGroupNameInput(input, groups));
    }

    function getAddButtonScore(button) {
        if (!button || button.disabled) return -1;
        const rect = button.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return -1;

        const text = cleanElementText(button);
        const label = [
            text,
            button.getAttribute("aria-label"),
            button.getAttribute("title")
        ].filter(Boolean).join(" ").toLowerCase();
        const signature = [
            button.className,
            button.getAttribute("data-testid"),
            (button.innerHTML || "").slice(0, 400)
        ].filter(Boolean).join(" ").toLowerCase();

        if (/(hapus|delete|remove|batal|cancel|close|tutup|silang|kurang|minus|trash|clear)/i.test(label + " " + signature)) {
            return -1;
        }

        let score = 0;
        if (/(tambah|add|plus)/i.test(label)) score += 10;
        if (label.trim() === "+") score += 9;
        if (/(simpan|save|ok)/i.test(label)) score += 4;
        if (/(plus|add)/i.test(signature)) score += 4;
        if (button.querySelector("svg")) score += 1;
        return score;
    }

    function findBestAddButton(scope) {
        if (!scope) return null;
        let best = null;
        let bestScore = 0;
        scope.querySelectorAll('button, [role="button"], [class*="btn" i]').forEach((button) => {
            const score = getAddButtonScore(button);
            if (score > bestScore) {
                bestScore = score;
                best = button;
            }
        });
        return best;
    }

    function findButtonNearInput(input, maxDepth = 2) {
        let node = input.parentElement;
        for (let depth = 0; node && node !== document.body && depth <= maxDepth; depth++, node = node.parentElement) {
            const button = findBestAddButton(node);
            if (button) return button;
        }
        return null;
    }

    function containerHasOptionControls(container, groups) {
        const inputs = [...container.querySelectorAll("input")].filter(isEditableVariationInput);
        if (inputs.some((input) => !isGroupNameInput(input, groups))) return true;
        const button = findBestAddButton(container);
        return !!button && getAddButtonScore(button) >= 4;
    }

    function findGroupScope(group, inputs, groups) {
        const target = normalizeVariationText(group.name);
        if (!target || target.length < 2) return null;

        let best = null;
        inputs.forEach((input) => {
            let node = input.parentElement;
            let depth = 1;
            while (node && node !== document.body && depth <= 10) {
                const content = getVariationContainerText(node);
                if (normalizeVariationText(content).includes(target)) {
                    if (containerHasOptionControls(node, groups)) {
                        const score = -content.length - depth * 10;
                        if (!best || score > best.score) {
                            best = { node, score };
                        }
                        break;
                    }
                }
                node = node.parentElement;
                depth++;
            }
        });
        return best?.node || null;
    }

    function buildVariationControl(groupName, scope, groups) {
        const optionInputs = getOptionInputsInScope(scope, groups);
        const emptyInputs = optionInputs.filter((input) => !String(input.value || "").trim());
        const input = emptyInputs.length ? emptyInputs[emptyInputs.length - 1] : null;
        return {
            groupName,
            scope,
            input,
            addButton: findBestAddButton(scope),
            commitButton: input ? findButtonNearInput(input, 2) : null
        };
    }

    function getShopeeVariationItems() {
        return [...document.querySelectorAll(".variation-edit-item")].filter(
            (item) => !item.closest(".variation-model-table-container, .variation-model-table")
        );
    }

    function getShopeeItemGroupName(item) {
        const input = item.querySelector(
            ".variation-name-panel input.eds-input__input, .variation-name-panel input, .variation-name-edit input"
        );
        if (!input) return "";
        return String(
            input.value ||
            input.getAttribute("modelvalue") ||
            input.getAttribute("value") ||
            ""
        ).trim();
    }

    function getShopeeItemOptionInputs(item) {
        return [...item.querySelectorAll(
            ".option-container > .options-item.drag-item .variation-input-item .variation-selector-input input"
        )].filter(isEditableVariationInput);
    }

    function getShopeeItemAddInput(item) {
        const selectors = [
            ".virtual-options-item .variation-input-item .variation-selector-input input.eds-input__input",
            ".virtual-options-item .variation-input-item .variation-selector-input input",
            ".virtual-options-item .variation-input-item input[placeholder='Masukkan']",
            ".virtual-options-item input.eds-input__input"
        ];
        for (const selector of selectors) {
            const input = item.querySelector(selector);
            if (input && isEditableVariationInput(input)) return input;
        }
        return null;
    }

    function buildShopeeVariationControl(groupName, item) {
        return {
            groupName,
            mode: "shopee",
            scope: item,
            block: item,
            input: getShopeeItemAddInput(item),
            findAddInput: () => getShopeeItemAddInput(item),
            getExistingValues: () =>
                getShopeeItemOptionInputs(item)
                    .map((input) => String(input.value || "").trim())
                    .filter(Boolean),
            addButton: null
        };
    }

    function findShopeeVariationControls(groups) {
        const items = getShopeeVariationItems();
        if (!items.length || !groups.length) return null;

        // Selalu pakai blok variasi pertama saja; tidak perlu cocokkan per nama grup.
        const firstItem = items[0];
        return [buildShopeeVariationControl(groups[0].name, firstItem)];
    }

    function findVariationOptionControls(groups) {
        const shopeeControls = findShopeeVariationControls(groups);
        if (shopeeControls && shopeeControls.every(Boolean)) {
            return shopeeControls;
        }

        const inputs = collectCandidateVariationInputs();
        const genericControls = groups.map((group) => {
            const scope = findGroupScope(group, inputs, groups);
            return scope ? buildVariationControl(group.name, scope, groups) : null;
        });

        if (!shopeeControls) return genericControls;
        return groups.map((_, index) => shopeeControls[index] || genericControls[index]);
    }

    function setVariationInputValue(input, value) {
        if (!input) return;
        input.focus();
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        if (setter) setter.call(input, String(value ?? ""));
        else input.value = String(value ?? "");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function dispatchEnterKey(el) {
        const options = {
            key: "Enter",
            code: "Enter",
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true
        };
        el.dispatchEvent(new KeyboardEvent("keydown", options));
        el.dispatchEvent(new KeyboardEvent("keypress", options));
        el.dispatchEvent(new KeyboardEvent("keyup", options));
    }

    async function ensureVariationAddInput(control, groups) {
        if (!control?.scope?.isConnected) return null;

        const optionInputs = getOptionInputsInScope(control.scope, groups);
        let input = control.input;
        const inputUsable =
            input &&
            input.isConnected &&
            optionInputs.includes(input) &&
            !String(input.value || "").trim();

        if (!inputUsable) {
            const emptyInputs = optionInputs.filter(
                (item) => !String(item.value || "").trim()
            );
            if (emptyInputs.length) {
                input = emptyInputs[emptyInputs.length - 1];
            } else {
                // UI bertipe baris input: klik tombol Tambah dulu untuk membuka
                // baris opsi baru yang masih kosong.
                const addButton = control.addButton?.isConnected
                    ? control.addButton
                    : findBestAddButton(control.scope);
                if (!addButton) return null;

                const beforeInputs = new Set(optionInputs);
                addButton.click();
                input = null;
                const deadline = Date.now() + 1300;
                while (Date.now() < deadline) {
                    await sleep(120);
                    const nowInputs = getOptionInputsInScope(control.scope, groups);
                    const fresh =
                        nowInputs.find((item) => !beforeInputs.has(item)) ||
                        nowInputs.find((item) => !item.value.trim());
                    if (fresh) {
                        input = fresh;
                        break;
                    }
                }
                if (!input) return null;
                control.addButton = findBestAddButton(control.scope);
            }
        }

        if (!input) return null;
        control.input = input;
        control.commitButton = findButtonNearInput(input, 2);
        return input;
    }

    async function waitForVariationOptionAdded(control, option, beforeState, inputUsed, groups) {
        const normOption = normalizeVariationText(option);
        for (let attempt = 0; attempt < 8; attempt++) {
            await sleep(150);

            const tableOptions = getExistingTableOptions(control.groupName);
            if (tableOptions.has(normOption) && !beforeState.tableOptions.has(normOption)) {
                return true;
            }

            const scope = control.scope?.isConnected ? control.scope : null;
            if (
                scope &&
                !beforeState.hadOption &&
                containerContainsOptionExactly(scope, option)
            ) {
                return true;
            }

            if (!inputUsed.isConnected) return true;
            if (String(inputUsed.value || "").trim() === "") return true;

            if (scope) {
                const optionInputs = getOptionInputsInScope(scope, groups);
                const newEmptyInput = optionInputs.some(
                    (item) =>
                        item !== inputUsed &&
                        !String(item.value || "").trim() &&
                        !beforeState.otherEmptyInputs.has(item)
                );
                if (newEmptyInput) return true;
            }
        }
        return false;
    }

    function resolveShopeeBlock(control) {
        if (control.block?.isConnected) return control.block;
        const items = getShopeeVariationItems();
        if (!items.length) return null;
        const target = normalizeVariationText(control.groupName);
        const matched = items.find(
            (item) => normalizeVariationText(getShopeeItemGroupName(item)) === target
        );
        const block = matched || (items.length === 1 ? items[0] : null);
        if (block) {
            control.block = block;
            control.scope = block;
        }
        return block;
    }

    async function waitForShopeeOptionAdded(control, option, beforeState, inputUsed) {
        const normOption = normalizeVariationText(option);
        for (let attempt = 0; attempt < 6; attempt++) {
            await sleep(150);

            const block = resolveShopeeBlock(control);
            if (!block) return false;

            const optionInputs = getShopeeItemOptionInputs(block);
            if (optionInputs.length > beforeState.optionCount) return true;
            if (
                optionInputs.some(
                    (input) => normalizeVariationText(input.value) === normOption
                )
            ) {
                return true;
            }

            const tableOptions = getExistingTableOptions(control.groupName);
            if (tableOptions.has(normOption) && !beforeState.tableOptions.has(normOption)) {
                return true;
            }

            if (inputUsed && !inputUsed.isConnected) return true;
            if (inputUsed && String(inputUsed.value || "").trim() === "") return true;

            const currentAddInput = getShopeeItemAddInput(block);
            if (currentAddInput && inputUsed && currentAddInput !== inputUsed) return true;
        }
        return false;
    }

    async function addShopeeVariationOption(control, option) {
        let block = resolveShopeeBlock(control);
        if (!block) return false;

        let input = getShopeeItemAddInput(block);
        if (!input) return false;

        const beforeState = {
            optionCount: getShopeeItemOptionInputs(block).length,
            tableOptions: new Set(getExistingTableOptions(control.groupName))
        };

        // Shopee: ketik di baris virtual paling bawah, lalu Enter untuk
        // memindahkannya menjadi opsi dan memunculkan baris kosong baru.
        setVariationInputValue(input, option);
        await sleep(50);
        dispatchEnterKey(input);

        let added = await waitForShopeeOptionAdded(control, option, beforeState, input);
        if (added) return true;

        // Trigger alternatif: blur/change (kalau Shopee commit saat fokus pindah).
        block = resolveShopeeBlock(control);
        input = input.isConnected ? input : (block ? getShopeeItemAddInput(block) : null);
        if (!input) return false;
        if (!String(input.value || "").trim()) setVariationInputValue(input, option);
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.blur();

        added = await waitForShopeeOptionAdded(control, option, beforeState, input);
        if (added) return true;

        // Trigger alternatif terakhir: Enter + blur pada baris virtual terbaru.
        block = resolveShopeeBlock(control);
        input = block ? getShopeeItemAddInput(block) : null;
        if (!input) return false;
        if (!String(input.value || "").trim()) setVariationInputValue(input, option);
        dispatchEnterKey(input);
        input.blur();
        return await waitForShopeeOptionAdded(control, option, beforeState, input);
    }

    async function addVariationOption(control, option, groups) {
        if (control?.mode === "shopee") {
            return await addShopeeVariationOption(control, option);
        }

        const input = await ensureVariationAddInput(control, groups);
        if (!input) return false;

        const scope = control.scope;
        const beforeState = {
            hadOption: containerContainsOptionExactly(scope, option),
            tableOptions: new Set(getExistingTableOptions(control.groupName)),
            otherEmptyInputs: new Set(
                getOptionInputsInScope(scope, groups).filter(
                    (item) => item !== input && !String(item.value || "").trim()
                )
            )
        };

        setVariationInputValue(input, option);

        const commitButton = findButtonNearInput(input, 2);
        if (commitButton && getAddButtonScore(commitButton) > 0) {
            commitButton.click();
        } else {
            dispatchEnterKey(input);
            input.blur();
        }

        let added = await waitForVariationOptionAdded(
            control,
            option,
            beforeState,
            input,
            groups
        );
        if (added) return true;

        // Coba trigger alternatif kalau trigger pertama tidak menghasilkan opsi.
        const liveInput = input.isConnected ? input : null;
        if (!liveInput) return false;
        if (!String(liveInput.value || "").trim()) {
            setVariationInputValue(liveInput, option);
        }
        dispatchEnterKey(liveInput);
        liveInput.blur();
        added = await waitForVariationOptionAdded(
            control,
            option,
            beforeState,
            liveInput,
            groups
        );
        if (added) return true;

        const scopeButton = control.addButton?.isConnected
            ? control.addButton
            : findBestAddButton(scope);
        if (scopeButton) {
            if (!String(liveInput.value || "").trim()) {
                setVariationInputValue(liveInput, option);
            }
            scopeButton.click();
            added = await waitForVariationOptionAdded(
                control,
                option,
                beforeState,
                liveInput,
                groups
            );
        }
        return added;
    }

    async function copyVariantList() {
        if (!checkStorage()) return;
        try {
            // Utamakan baca langsung dari grup variasi pertama di form Shopee.
            const firstItem = getShopeeVariationItems()[0] || null;
            const formOptions = firstItem
                ? getShopeeItemOptionInputs(firstItem)
                    .map((input) => String(input.value || "").trim())
                    .filter(Boolean)
                : [];
            const tableGroup = getVariationGroupsFromTable()[0] || null;
            const options = formOptions.length
                ? formOptions
                : (tableGroup?.options || []);

            const normalized = normalizeSavedVariationGroups({ options });
            if (!normalized.length) {
                status.textContent = "List variasi tidak ditemukan";
                return;
            }

            const cleanOptions = normalized[0].options;
            const payload = {
                version: 2,
                groupName: firstItem ? getShopeeItemGroupName(firstItem) || "Variasi" : (tableGroup?.name || "Variasi"),
                options: cleanOptions,
                copiedAt: Date.now()
            };
            await chrome.storage.local.set({ [STORAGE_KEY_NAMES]: payload });
            status.textContent = `${cleanOptions.length} Opsi Disalin`;
        } catch (err) {
            console.error("Copy List Variasi Error: ", err);
            status.textContent = "Gagal salin list variasi";
        }
    }

    async function pasteVariantList() {
        if (!checkStorage()) return;
        try {
            const result = await chrome.storage.local.get(STORAGE_KEY_NAMES);
            const groups = normalizeSavedVariationGroups(result?.[STORAGE_KEY_NAMES]);
            if (!groups.length) {
                status.textContent = "Tidak ada list variasi";
                return;
            }

            let controls = findVariationOptionControls(groups);
            let added = 0;
            let skipped = 0;
            let failed = 0;
            let missingGroups = 0;

            for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
                const group = groups[groupIndex];
                let control = controls[groupIndex];
                const existingOptions = getExistingTableOptions(group.name);
                if (control?.mode === "shopee") {
                    control.getExistingValues().forEach((value) => {
                        const normalized = normalizeVariationText(value);
                        if (normalized) existingOptions.add(normalized);
                    });
                } else if (control?.scope?.isConnected) {
                    getOptionInputsInScope(control.scope, groups).forEach((input) => {
                        const value = normalizeVariationText(input.value);
                        if (value) existingOptions.add(value);
                    });
                }
                const missingOptions = group.options.filter(
                    (option) => !existingOptions.has(normalizeVariationText(option))
                );
                skipped += group.options.length - missingOptions.length;
                if (!missingOptions.length) continue;
                if (!control) {
                    missingGroups++;
                    continue;
                }

                for (const option of missingOptions) {
                    const optionKey = normalizeVariationText(option);
                    status.textContent = `Menambah ${option}...`;
                    if (control?.mode === "shopee") {
                        if (
                            !control.block?.isConnected ||
                            !control.findAddInput()
                        ) {
                            controls = findVariationOptionControls(groups);
                            control = controls[groupIndex];
                        }
                    } else if (!control?.input || !control.input.isConnected) {
                        controls = findVariationOptionControls(groups);
                        control = controls[groupIndex];
                    }
                    if (!control) {
                        missingGroups++;
                        break;
                    }

                    const ok = await addVariationOption(control, option, groups);
                    if (ok) {
                        added++;
                        existingOptions.add(optionKey);
                        await sleep(180);
                    } else {
                        failed++;
                        break;
                    }
                }
            }

            if (failed > 0) {
                status.textContent = `${added} Ditambah, ${failed} Gagal`;
            } else if (added === 0 && skipped > 0) {
                status.textContent = `${skipped} Opsi sudah ada`;
            } else if (added === 0 && missingGroups > 0) {
                status.textContent = "Grup/input variasi tidak ditemukan";
            } else if (missingGroups > 0) {
                status.textContent = `${added} Ditambah (${missingGroups} grup skip)`;
            } else if (skipped > 0) {
                status.textContent = `${added} Ditambah (${skipped} skip)`;
            } else {
                status.textContent = `${added} Opsi Ditambah`;
            }
        } catch (err) {
            console.error("Paste List Variasi Error: ", err);
            status.textContent = "Gagal tempel list variasi";
        }
    }

    async function copyData() {
        if (!checkStorage()) return;

        const data = {};
        const rowInfos = getTableRowInfos();
        if (rowInfos.length === 0) {
            status.textContent = "0 Variasi Di-copy";
            return;
        }

        rowInfos.forEach((info) => {
            const row = info.row;
            const variant = String(info.variantName || "").trim();
            if (!variant) return;

            const sku = getFieldValue(row, "skuModel");
            const price = getFieldValue(row, "priceModel");
            const stock = getFieldValue(row, "stockModel");
            const weight = getFieldValue(row, "weightModel");
            const width = getFieldValue(row, "dimensionModel.width");
            const length = getFieldValue(row, "dimensionModel.length");
            const height = getFieldValue(row, "dimensionModel.height");

            data[normalize(variant)] = {
                variant,
                variations: info.variations,
                sku,
                price,
                stock,
                weight,
                width,
                length,
                height
            };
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

    function buildVariantDataLookup(data) {
        const byKey = new Map();
        const byVariations = [];
        const entries = [];
        Object.values(data || {}).forEach((entry) => {
            if (!entry || typeof entry !== "object") return;
            entries.push(entry);
            if (entry.variant) {
                byKey.set(normalize(entry.variant), entry);
                byKey.set(normalizeDataMatch(entry.variant), entry);
            }
            if (entry.variations && typeof entry.variations === "object") {
                byVariations.push(entry);
            }
        });
        return { byKey, byVariations, entries };
    }

    function variationMapsMatch(targetVars, sourceVars) {
        const targetValues = Object.values(targetVars || {})
            .filter(Boolean)
            .map(normalizeDataMatch)
            .sort();
        const sourceValues = Object.values(sourceVars || {})
            .filter(Boolean)
            .map(normalizeDataMatch)
            .sort();
        if (!targetValues.length || targetValues.length !== sourceValues.length) {
            return false;
        }
        return targetValues.every((value, index) => value === sourceValues[index]);
    }

    function findSourceForTableRow(rowInfo, data, lookup) {
        if (
            rowInfo.variations &&
            Object.keys(rowInfo.variations).length &&
            lookup.byVariations.length
        ) {
            const matched = lookup.byVariations.find((entry) =>
                variationMapsMatch(rowInfo.variations, entry.variations)
            );
            if (matched) return matched;
        }

        const values = Object.values(rowInfo.variations || {}).filter(Boolean);
        const names = [rowInfo.variantName, rowInfo.oldName];
        if (values.length) {
            names.push(values.join(", "));
            names.push(values.join(" "));
            names.push(values.join(""));
        }

        for (const name of names) {
            if (!name) continue;
            const strictKey = normalize(name);
            if (lookup.byKey.has(strictKey)) return lookup.byKey.get(strictKey);
            if (data[strictKey]) return data[strictKey];
            const looseKey = normalizeDataMatch(name);
            if (lookup.byKey.has(looseKey)) return lookup.byKey.get(looseKey);
            for (const entry of lookup.entries) {
                if (entry.variant && normalizeDataMatch(entry.variant) === looseKey) {
                    return entry;
                }
            }
        }

        return null;
    }

    async function applyDataEntryToRow(row, source) {
        const fields = ["sku", "price", "stock", "weight", "width", "length", "height"];
        const touchedInputs = [];
        for (const key of fields) {
            if (!source[key]) continue;
            const input = getFieldInput(row, fieldKeyToModel(key));
            if (input) {
                setValue(input, source[key]);
                touchedInputs.push(input);
            }
        }
        if (!touchedInputs.length) return false;

        // Beri waktu Vue Shopee memproses semua nilai dulu, baru trigger change
        // supaya validasi (mis. dimensi) menilai kondisi lengkap.
        await sleep(80);
        for (const input of touchedInputs) {
            if (!input.isConnected) continue;
            input.dispatchEvent(new Event("change", { bubbles: true }));
        }

        // Pass kedua setelah state Vue stabil.
        await sleep(150);
        for (const input of touchedInputs) {
            if (!input.isConnected) continue;
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
            input.dispatchEvent(new Event("change", { bubbles: true }));
        }

        // Terakhir baru blur: sekarang semua kolom dimensi sudah terisi, jadi
        // validasi Shopee menghitung kondisi lengkap dan warning merah hilang.
        await sleep(120);
        for (const input of touchedInputs) {
            if (!input.isConnected) continue;
            input.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
            input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        }
        return true;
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

            const rowInfos = getTableRowInfos();
            if (rowInfos.length === 0) {
                status.textContent = "Tabel tidak ditemukan";
                return;
            }

            const lookup = buildVariantDataLookup(data);
            let updated = 0;

            for (const info of rowInfos) {
                const source = findSourceForTableRow(info, data, lookup);
                if (!source) continue;
                if (await applyDataEntryToRow(info.row, source)) updated++;
                await sleep(40);
            }

            // Fallback terakhir: kalau sama sekali tidak ada yang cocok by nama
            // tapi jumlah baris source dan target sama, pasangkan by urutan.
            if (
                updated === 0 &&
                lookup.entries.length > 0 &&
                lookup.entries.length === rowInfos.length
            ) {
                for (let i = 0; i < rowInfos.length; i++) {
                    if (await applyDataEntryToRow(rowInfos[i].row, lookup.entries[i])) updated++;
                    await sleep(40);
                }
            }

            status.textContent = updated > 0 ? `${updated} Di-tempel` : "0 Di-tempel (Beda nama)";
        } catch (err) {
            if (isExtensionContextInvalidated(err)) {
                status.textContent = "Refresh halaman (extension di-reload)";
                return;
            }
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
            await chrome.storage.local.remove([STORAGE_KEY, STORAGE_KEY_NAMES]);
            status.textContent = "Data bersih";
        } catch (err) {
            status.textContent = "Gagal bersihkan";
        }
    }

    function sendRoomMessage(message) {
        return new Promise((resolve) => {
            if (!chrome?.runtime?.sendMessage) {
                resolve({ ok: false, error: "Extension perlu di-reload." });
                return;
            }
            try {
                chrome.runtime.sendMessage(message, (response) => {
                    const runtimeError = chrome.runtime.lastError;
                    if (runtimeError) {
                        resolve({
                            ok: false,
                            error: runtimeError.message || "Gagal menghubungi background."
                        });
                        return;
                    }
                    resolve(response || { ok: false, error: "Tidak ada respon dari background." });
                });
            } catch (error) {
                resolve({
                    ok: false,
                    error: error instanceof Error ? error.message : String(error)
                });
            }
        });
    }

    function normalizeRoomCodeInput(value) {
        return String(value || "")
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "");
    }

    function readRoomForm() {
        const baseUrl = String(
            roomUrlInput?.value || DEFAULT_ROOM_BASE_URL || ""
        ).trim().replace(/\/+$/, "");
        const code = normalizeRoomCodeInput(roomCodeInput?.value || "");
        if (roomCodeInput && roomCodeInput.value !== code) roomCodeInput.value = code;
        return { baseUrl, code };
    }

    async function loadRoomConfig() {
        if (!chrome?.storage?.local) return;
        const result = await chrome.storage.local.get(STORAGE_KEY_ROOM);
        const config = result?.[STORAGE_KEY_ROOM] || {};
        if (roomUrlInput) roomUrlInput.value = config.baseUrl || DEFAULT_ROOM_BASE_URL || "";
        if (roomCodeInput) roomCodeInput.value = normalizeRoomCodeInput(config.code || "");
    }

    async function saveRoomConfig() {
        if (!chrome?.storage?.local) return;
        const { baseUrl, code } = readRoomForm();
        await chrome.storage.local.set({
            [STORAGE_KEY_ROOM]: { baseUrl, code }
        });
    }

    function setRoomCode(code) {
        const normalized = normalizeRoomCodeInput(code);
        if (roomCodeInput) roomCodeInput.value = normalized;
        return normalized;
    }

    function validateRoomBaseUrl(baseUrl) {
        if (!baseUrl) return "URL worker room sync belum diisi.";
        try {
            const url = new URL(baseUrl);
            if (url.protocol !== "https:" && url.protocol !== "http:") {
                return "URL worker harus diawali http:// atau https://.";
            }
        } catch (_) {
            return "URL worker tidak valid.";
        }
        return "";
    }

    async function getLocalRoomPayload() {
        const stored = await chrome.storage.local.get([STORAGE_KEY, STORAGE_KEY_NAMES]);
        const payload = {};
        const data = stored?.[STORAGE_KEY];
        if (data && typeof data === "object" && Object.keys(data).length > 0) {
            payload.data = data;
        }
        const list = stored?.[STORAGE_KEY_NAMES];
        if (isValidSavedVariantList(list)) {
            payload.list = list;
        }
        return payload;
    }

    function describeRoomPayload(payload) {
        const parts = [];
        if (payload?.data && Object.keys(payload.data).length) {
            parts.push(`${Object.keys(payload.data).length} data`);
        }
        const list = payload?.list;
        if (isValidSavedVariantList(list)) {
            const groups =
                Array.isArray(list.options)
                    ? [{ options: list.options }]
                    : (Array.isArray(list.groups) ? [list.groups[0]] : []);
            const options = groups.reduce(
                (sum, group) => sum + (Array.isArray(group.options) ? group.options.length : 0),
                0
            );
            if (options) parts.push(`${options} opsi`);
        }
        return parts.join(", ");
    }

    function formatRoomTime(timestamp) {
        const date = new Date(Number(timestamp) || 0);
        if (!Number.isFinite(date.getTime()) || date.getTime() <= 0) return "";
        try {
            return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
        } catch (_) {
            return "";
        }
    }

    async function roomSave() {
        if (!checkStorage()) return;
        try {
            const { baseUrl, code } = readRoomForm();
            const baseError = validateRoomBaseUrl(baseUrl);
            if (baseError) {
                status.textContent = baseError;
                roomUrlInput?.focus();
                return;
            }

            const payload = await getLocalRoomPayload();
            if (!payload.data && !payload.list) {
                status.textContent = "Belum ada data untuk dikirim";
                return;
            }

            await saveRoomConfig();
            status.textContent = code ? "Mengirim ke room..." : "Membuat room...";

            let result;
            if (code) {
                result = await sendRoomMessage({
                    action: "ROOM_SAVE",
                    baseUrl,
                    code,
                    payload
                });
                if (!result.ok && result.status === 404) {
                    // Room lama sudah kedaluwarsa: buat room baru otomatis.
                    result = await sendRoomMessage({
                        action: "ROOM_CREATE",
                        baseUrl,
                        payload
                    });
                    if (result.ok) {
                        const newCode = setRoomCode(result.room?.code || "");
                        await saveRoomConfig();
                        status.textContent = `Room baru: ${newCode}`;
                        return;
                    }
                }
            } else {
                result = await sendRoomMessage({
                    action: "ROOM_CREATE",
                    baseUrl,
                    payload
                });
            }

            if (!result.ok) {
                status.textContent = result.error || "Gagal kirim ke room";
                return;
            }

            const savedCode = setRoomCode(result.room?.code || code);
            await saveRoomConfig();
            status.textContent = `Terkirim: ${savedCode}`;
        } catch (err) {
            console.error("Room Save Error: ", err);
            status.textContent = "Gagal kirim ke room";
        }
    }

    async function roomLoad() {
        if (!checkStorage()) return;
        try {
            const { baseUrl, code } = readRoomForm();
            const baseError = validateRoomBaseUrl(baseUrl);
            if (baseError) {
                status.textContent = baseError;
                roomUrlInput?.focus();
                return;
            }
            if (!/^[A-Z0-9]{8}$/.test(code)) {
                status.textContent = "Kode room harus 8 karakter";
                roomCodeInput?.focus();
                return;
            }

            status.textContent = "Mengambil dari room...";
            const result = await sendRoomMessage({
                action: "ROOM_GET",
                baseUrl,
                code
            });

            if (!result.ok) {
                if (result.status === 404) {
                    status.textContent = "Room tidak ditemukan/kedaluwarsa";
                } else {
                    status.textContent = result.error || "Gagal ambil room";
                }
                return;
            }

            const room = result.room || {};
            const payload = room.payload || {};
            const toSave = {};
            if (payload.data && typeof payload.data === "object" && Object.keys(payload.data).length) {
                toSave[STORAGE_KEY] = payload.data;
            }
            if (isValidSavedVariantList(payload.list)) {
                toSave[STORAGE_KEY_NAMES] = payload.list;
            }
            // Snapshot room menggantikan buffer lokal, supaya data lama tidak
            // ikut terpakai kalau room hanya berisi list variasi.
            await chrome.storage.local.remove([STORAGE_KEY, STORAGE_KEY_NAMES]);
            if (Object.keys(toSave).length) {
                await chrome.storage.local.set(toSave);
            }

            setRoomCode(room.code || code);
            await saveRoomConfig();
            const summary = describeRoomPayload(payload);
            const time = formatRoomTime(room.updatedAt);
            status.textContent = `Diambil: ${summary || "room kosong"}${time ? ` (${time})` : ""}`;
        } catch (err) {
            console.error("Room Load Error: ", err);
            status.textContent = "Gagal ambil dari room";
        }
    }

    async function copyRoomCode() {
        const { code } = readRoomForm();
        if (!code) {
            status.textContent = "Kode room kosong";
            roomCodeInput?.focus();
            return;
        }
        try {
            await navigator.clipboard.writeText(code);
            status.textContent = `Kode disalin: ${code}`;
        } catch (_) {
            if (roomCodeInput) {
                roomCodeInput.focus();
                roomCodeInput.select();
                try {
                    document.execCommand("copy");
                    status.textContent = `Kode disalin: ${code}`;
                    return;
                } catch (__) {
                    // Abaikan fallback.
                }
            }
            status.textContent = "Gagal salin kode room";
        }
    }

    function buildPanel() {
        if (document.getElementById("svc-panel")) return;

        const PL = "#ee4d2d", PL_LIGHT = "#fde2db", PL_DARK = "#c63918";

        const style = document.createElement("style");
        style.textContent = [
            "#svc-panel {",
            "  position: fixed; top: 120px; right: 20px; width: 200px;",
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
            "  max-height: 520px; opacity: 1;",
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
            ".svc-btn-secondary { background: linear-gradient(135deg, #0891b2, #065f73); }",
            ".svc-btn-secondary:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(8,145,178,0.3); }",
            ".svc-btn-danger { background: linear-gradient(135deg, #dc2626, #b91c1c); }",
            ".svc-btn-danger:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(220,38,38,0.3); }",
            ".svc-divider { height: 1px; background: " + PL_LIGHT + "; margin: 7px 0; opacity: 0.5; }",
            ".svc-room-title {",
            "  font-size: 11px; font-weight: 700; color: " + PL_DARK + ";",
            "  margin: 2px 0 6px; text-align: center; letter-spacing: 0.3px;",
            "}",
            ".svc-input {",
            "  box-sizing: border-box; width: 100%; height: 30px; margin-bottom: 6px;",
            "  padding: 0 8px; border: 1px solid rgba(238,77,45,0.22); border-radius: 7px;",
            "  background: rgba(255,255,255,0.85); color: #1f2937;",
            "  font-family: inherit; font-size: 11px; font-weight: 500; outline: none;",
            "}",
            ".svc-input:focus { border-color: " + PL + "; box-shadow: 0 0 0 2px rgba(238,77,45,0.12); }",
            ".svc-room-row { display: flex; align-items: flex-start; gap: 4px; margin-bottom: 6px; }",
            ".svc-room-row .svc-input { margin-bottom: 0; min-width: 0; flex: 1; }",
            ".svc-body button.svc-room-copy {",
            "  flex: 0 0 auto; width: auto; height: 30px; margin: 0; padding: 0 8px;",
            "  font-size: 10px; border-radius: 7px;",
            "}",
            ".svc-dragging { cursor: grabbing !important; opacity: 0.9; }",
            "#svc-status {",
            "  font-size: 11px; text-align: center; color: " + PL_DARK + ";",
            "  font-weight: 600; line-height: 1.35; padding-top: 6px; margin-top: 2px;",
            "  border-top: 1px solid rgba(238,77,45,0.1);",
            "  transition: opacity 0.25s ease, max-height 0.3s ease, padding 0.3s ease;",
            "  max-height: 64px; opacity: 1; overflow: hidden;",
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
            '  <button id="svc-copy-list" class="svc-btn-secondary">Salin List Variasi</button>',
            '  <button id="svc-paste-list" class="svc-btn-secondary">Tempel List Variasi</button>',
            '  <div class="svc-divider"></div>',
            '  <button id="svc-copy" class="svc-btn-primary">Salin Data</button>',
            '  <button id="svc-paste" class="svc-btn-primary">Tempel Data</button>',
            '  <div class="svc-divider"></div>',
            '  <div class="svc-room-title">Room Sync</div>',
            '  <input id="svc-room-url" class="svc-input" type="url" placeholder="URL worker" autocomplete="off" spellcheck="false">',
            '  <div class="svc-room-row">',
            '    <input id="svc-room-code" class="svc-input" type="text" placeholder="Kode room" autocomplete="off" spellcheck="false" maxlength="12">',
            '    <button id="svc-room-copy-code" class="svc-btn-secondary svc-room-copy" type="button" title="Salin kode room">Salin</button>',
            '  </div>',
            '  <button id="svc-room-save" class="svc-btn-primary">Kirim ke Room</button>',
            '  <button id="svc-room-load" class="svc-btn-primary">Ambil dari Room</button>',
            '  <div class="svc-divider"></div>',
            '  <button id="svc-clear" class="svc-btn-danger">Bersihkan</button>',
            '</div>',
            '<div id="svc-status">Siap</div>'
        ].join("\n");
        document.body.appendChild(panel);

        status = document.getElementById("svc-status");
        roomUrlInput = document.getElementById("svc-room-url");
        roomCodeInput = document.getElementById("svc-room-code");
        document.getElementById("svc-copy").onclick = copyData;
        document.getElementById("svc-paste").onclick = pasteData;
        document.getElementById("svc-copy-list").onclick = copyVariantList;
        document.getElementById("svc-paste-list").onclick = pasteVariantList;
        document.getElementById("svc-room-save").onclick = roomSave;
        document.getElementById("svc-room-load").onclick = roomLoad;
        document.getElementById("svc-room-copy-code").onclick = copyRoomCode;
        document.getElementById("svc-clear").onclick = clearData;

        roomUrlInput.addEventListener("change", () => {
            saveRoomConfig().catch(() => {});
        });
        roomCodeInput.addEventListener("input", () => {
            const normalized = normalizeRoomCodeInput(roomCodeInput.value);
            if (roomCodeInput.value !== normalized) roomCodeInput.value = normalized;
        });
        roomCodeInput.addEventListener("change", () => {
            saveRoomConfig().catch(() => {});
        });
        loadRoomConfig().catch(() => {});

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
