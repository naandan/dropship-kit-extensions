(() => {
  if (window.__JKN_BS_EXT__) return;
  window.__JKN_BS_EXT__ = true;

  var STORAGE_KEY = 'jkn_variant_data';
  var PANEL_STORAGE_KEY = 'jkn_bs_panel_state';
  var statusEl;

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/[-_/|·•]/g, '')
      .trim();
  }

  function isAddPage() {
    return /\/add(\.htm)?/.test(window.location.pathname);
  }

  function getOrderedKeys(data) {
    return Object.keys(data)
      .map(function (key, index) {
        var item = data[key];
        return { key: key, order: typeof item.order === 'number' ? item.order : index + 1 };
      })
      .sort(function (a, b) { return a.order - b.order; })
      .map(function (entry) { return entry.key; });
  }

  function calcSellingPrice(rawPrice) {
    if (!rawPrice || rawPrice <= 0) return 0;
    var base;
    if (rawPrice < 10000) {
      base = rawPrice * 3;
    } else if (rawPrice <= 500000) {
      base = rawPrice * 2;
    } else {
      base = rawPrice + 500000;
    }
    return Math.ceil(base / 5000) * 5000 - 1;
  }

  function setValue(input, value) {
    if (!input) return;
    try {
      input.focus();

      var setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype, 'value'
      )?.set;

      if (setter) {
        setter.call(input, String(value ?? ''));
      } else {
        input.value = String(value ?? '');
      }

      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new Event('blur', { bubbles: true }));
    } catch (e) {
      console.warn('Gagal set nilai input:', e);
    }
  }

  function dispatchEnter(el) {
    var opts = {
      key: 'Enter', keyCode: 13, which: 13,
      code: 'Enter', bubbles: true, cancelable: true
    };
    el.dispatchEvent(new KeyboardEvent('keydown', opts));
    el.dispatchEvent(new KeyboardEvent('keypress', opts));
    el.dispatchEvent(new KeyboardEvent('keyup', opts));
  }

  function waitForNode(fetcher, timeout) {
    return new Promise(function (resolve) {
      var start = Date.now();
      (function poll() {
        var el = null;
        try { el = fetcher(); } catch (e) {}
        if (el) return resolve(el);
        if (Date.now() - start > timeout) return resolve(null);
        setTimeout(poll, 120);
      })();
    });
  }

  function waitForRows() {
    return new Promise(function (resolve) {
      var start = Date.now();
      (function poll() {
        var rows = document.querySelectorAll('tr.vxe-body--row');
        if (rows.length > 0) return resolve(rows);
        if (Date.now() - start > 10000) return resolve([]);
        setTimeout(poll, 200);
      })();
    });
  }

  function findVariantNameInput() {
    var body = document.querySelector('.variation_single_body, .variation_body');
    var selectors = [
      'input[autoid="add_variation_second_name_text0"]',
      'input[autoid="add_variation_first_name_text0"]',
      'input[autoid^="add_variation"][autoid*="name_text0"]'
    ];
    var i, el;
    for (i = 0; i < selectors.length; i++) {
      el = (body ? body.querySelector(selectors[i]) : null) || document.querySelector(selectors[i]);
      if (el) return el;
    }
    el = (body ? body.querySelector('input[autoid], input.ant-input, input[type="text"]') : null) ||
      document.querySelector('.variation_single_body input[autoid], .variation_single_body input.ant-input');
    return el || null;
  }

  function waitForNameInput() {
    return waitForNode(findVariantNameInput, 6000);
  }

  async function pasteNames() {
    try {
      var result = await chrome.storage.local.get(STORAGE_KEY);
      var data = result[STORAGE_KEY];

      if (!data || Object.keys(data).length === 0) {
        statusEl.textContent = 'Tidak ada data';
        return;
      }

      var names = [];
      getOrderedKeys(data).forEach(function (key) {
        var name = data[key].variant || data[key].originalTitle;
        if (name) names.push(name);
      });

      if (names.length === 0) {
        statusEl.textContent = 'Tidak ada nama';
        return;
      }

      var input = await waitForNameInput();
      if (!input) {
        statusEl.textContent = 'Input variasi tidak ditemukan';
        return;
      }

      var added = 0;
      for (var i = 0; i < names.length; i++) {
        statusEl.textContent = 'Menambahkan ' + (i + 1) + '/' + names.length + '...';

        if (!input.isConnected) {
          input = await waitForNode(findVariantNameInput, 4000);
          if (!input) continue;
        }

        var maxlen = parseInt(input.getAttribute('maxlength')) || 20;
        setValue(input, names[i].slice(0, maxlen));
        await new Promise(function (r) { setTimeout(r, 80); });
        dispatchEnter(input);
        added++;
        await new Promise(function (r) { setTimeout(r, 350); });
      }

      statusEl.textContent = added > 0 ? added + ' Ditambahkan' + (isAddPage() ? ', lalu Tempel Data' : '') : 'Gagal tambah';
    } catch (err) {
      console.error('Paste Names Error:', err);
      statusEl.textContent = 'Gagal tempel nama';
    }
  }

  function findItemByText(text, matchItems) {
    var norm = normalize(text);
    if (!norm) return null;
    for (var i = 0; i < matchItems.length; i++) {
      if (matchItems[i].normName === norm || matchItems[i].normName20 === norm) {
        return matchItems[i].item;
      }
    }
    return null;
  }

  function cellText(cell) {
    return String(cell ? (cell.innerText || cell.textContent || '') : '').trim();
  }

  async function pasteData() {
    try {
      var result = await chrome.storage.local.get(STORAGE_KEY);
      var data = result[STORAGE_KEY];

      if (!data || Object.keys(data).length === 0) {
        statusEl.textContent = 'Tidak ada data';
        return;
      }

      var matchItems = Object.keys(data).map(function (key) {
        var item = data[key];
        if (!item.sellingPrice || item.sellingPrice <= 0) {
          item.sellingPrice = calcSellingPrice(item.rawPrice);
        }
        var name = item.variant || item.originalTitle || '';
        return {
          normName: normalize(name),
          normName20: normalize(String(name).slice(0, 20)),
          item: item
        };
      });

      var rows = await waitForRows();
      if (rows.length === 0) {
        statusEl.textContent = 'Tabel variasi tidak ditemukan. Tempel Nama dulu, lalu tunggu tabel muncul.';
        return;
      }

      var nameColIndex = 1;
      var updated = 0;
      var firstRowCells = null;

      for (var i = 0; i < rows.length; i++) {
        var cells = rows[i].querySelectorAll('td');
        if (cells.length === 0) continue;

        if (firstRowCells === null) {
          firstRowCells = Array.prototype.slice.call(cells).map(cellText);
        }

        var nameCell = cells[nameColIndex] || cells[0];
        var match = findItemByText(cellText(nameCell), matchItems);

        if (!match) {
          for (var c = 0; c < cells.length; c++) {
            var found = findItemByText(cellText(cells[c]), matchItems);
            if (found) {
              match = found;
              nameColIndex = c;
              break;
            }
          }
        }

        if (!match) continue;

        var skuInput = rows[i].querySelector('input[autoid^="variation_sku_text_"]');
        var priceInput = rows[i].querySelector('input[autoid^="variation_price_text_"]');
        var weightInput = rows[i].querySelector('input[autoid^="variation_weight_size_text_"]');

        if (skuInput && match.sku) setValue(skuInput, match.sku);
        if (priceInput && match.sellingPrice) setValue(priceInput, match.sellingPrice);
        if (weightInput && match.weight) setValue(weightInput, match.weight);

        var stockInput = rows[i].querySelector('input[autoid^="variation_stock_text_"]');
        if (stockInput && match.stock !== undefined) setValue(stockInput, match.stock);

        updated++;
        await new Promise(function (r) { setTimeout(r, 60); });
      }

      if (updated > 0) {
        statusEl.textContent = updated + ' Di-tempel';
      } else {
        var preview = (firstRowCells || ['?'])
          .slice(0, 4)
          .map(function (t) { return t.length > 30 ? t.slice(0, 30) + '…' : t; })
          .join(' | ');
        statusEl.textContent = '0 Di-tempel. Baris1: [' + preview + ']';
      }
    } catch (err) {
      console.error('Paste Data Error:', err);
      statusEl.textContent = 'Gagal tempel data';
    }
  }

  async function clearData() {
    try {
      await chrome.storage.local.remove([STORAGE_KEY]);
      statusEl.textContent = 'Data bersih';
    } catch (err) {
      statusEl.textContent = 'Gagal bersihkan';
    }
  }

  function buildPanel() {
    if (document.getElementById('jkn-bs-panel')) return;

    var style = document.createElement('style');
    style.textContent = [
      '#jkn-bs-panel {',
      '  position: fixed; top: 120px; right: 20px; width: 175px;',
      '  background: rgba(255,255,255,0.94);',
      '  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);',
      '  border: 1px solid rgba(37,99,235,0.15);',
      '  border-radius: 14px; padding: 14px; z-index: 2147483647;',
      '  box-shadow: 0 10px 40px -8px rgba(0,0,0,0.15), 0 1px 3px rgba(0,0,0,0.04);',
      '  font-family: -apple-system, BlinkMacSystemFont, sans-serif;',
      '  overflow: hidden;',
      '  will-change: transform;',
      '  transition: width 0.3s cubic-bezier(0.4,0,0.2,1), right 0.3s ease, border-radius 0.3s ease, padding 0.3s ease;',
      '}',
      '#jkn-bs-panel.jkn-collapsed {',
      '  width: 44px; right: 0;',
      '  border-radius: 14px 0 0 14px; padding: 14px 8px;',
      '  border-right: none;',
      '  box-shadow: 0 4px 20px -4px rgba(0,0,0,0.12);',
      '}',
      '.jkn-bs-header {',
      '  display: flex; align-items: center; justify-content: space-between;',
      '  margin-bottom: 10px; cursor: grab; user-select: none;',
      '}',
      '.jkn-bs-header:active { cursor: grabbing; }',
      '.jkn-bs-title {',
      '  font-size: 13px; font-weight: 700; color: #2563eb; white-space: nowrap;',
      '}',
      '.jkn-collapsed .jkn-bs-title {',
      '  writing-mode: vertical-rl; text-orientation: mixed;',
      '  font-size: 11px; letter-spacing: 2px; margin: 0 auto;',
      '}',
      '.jkn-toggle-btn {',
      '  width: 24px; height: 24px; flex-shrink: 0; padding: 0;',
      '  border: 1px solid rgba(37,99,235,0.12); border-radius: 6px;',
      '  background: transparent; color: #2563eb; cursor: pointer;',
      '  font-size: 10px; line-height: 1; display: grid; place-items: center;',
      '  transition: all 0.2s;',
      '}',
      '.jkn-toggle-btn:hover {',
      '  background: #eff6ff; border-color: rgba(37,99,235,0.25);',
      '}',
      '.jkn-collapsed .jkn-toggle-btn { transform: rotate(180deg); }',
      '.jkn-bs-body {',
      '  transition: opacity 0.25s ease, max-height 0.3s ease;',
      '  max-height: 200px; opacity: 1;',
      '}',
      '.jkn-collapsed .jkn-bs-body {',
      '  opacity: 0; max-height: 0; overflow: hidden; pointer-events: none;',
      '}',
      '.jkn-bs-body button {',
      '  width: 100%; height: 34px; margin-bottom: 7px; border: none;',
      '  border-radius: 8px; cursor: pointer; color: #fff;',
      '  font-weight: 600; font-size: 12px; transition: all 0.2s;',
      '  font-family: inherit;',
      '}',
      '.jkn-btn-primary { background: linear-gradient(135deg, #2563eb, #1d4ed8); }',
      '.jkn-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(37,99,235,0.3); }',
      '.jkn-btn-danger { background: linear-gradient(135deg, #dc2626, #b91c1c); }',
      '.jkn-btn-danger:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(220,38,38,0.3); }',
      '.jkn-dragging { cursor: grabbing !important; opacity: 0.9; }',
      '#jkn-bs-status {',
      '  font-size: 11px; text-align: center; color: #1e40af;',
      '  font-weight: 600; padding-top: 6px; margin-top: 2px;',
      '  border-top: 1px solid rgba(37,99,235,0.1);',
      '  transition: opacity 0.25s ease, max-height 0.3s ease, padding 0.3s ease;',
      '  max-height: 40px; opacity: 1; overflow: hidden;',
      '}',
      '.jkn-collapsed #jkn-bs-status {',
      '  opacity: 0; max-height: 0; padding: 0; border: none; pointer-events: none;',
      '}'
    ].join('\n');
    document.head.appendChild(style);

    var panel = document.createElement('div');
    panel.id = 'jkn-bs-panel';
    panel.innerHTML = [
      '<div class="jkn-bs-header">',
      '  <span class="jkn-bs-title">Collector</span>',
      '  <button id="jkn-toggle-btn" class="jkn-toggle-btn">&#9664;</button>',
      '</div>',
      '<div class="jkn-bs-body">',
      '  <button id="jkn-paste-names" class="jkn-btn-primary">Tempel Nama</button>',
      '  <button id="jkn-paste-data" class="jkn-btn-primary">Tempel Data</button>',
      '  <button id="jkn-clear" class="jkn-btn-danger">Bersihkan</button>',
      '</div>',
      '<div id="jkn-bs-status">Siap</div>'
    ].join('');
    document.body.appendChild(panel);

    statusEl = document.getElementById('jkn-bs-status');
    document.getElementById('jkn-paste-names').onclick = pasteNames;
    document.getElementById('jkn-paste-data').onclick = pasteData;
    document.getElementById('jkn-clear').onclick = clearData;

    // State persistence
    function savePanelState() {
      var state = {
        collapsed: panel.classList.contains('jkn-collapsed'),
        top: parseInt(panel.style.top) || panel.getBoundingClientRect().top,
        left: panel.style.left ? parseInt(panel.style.left) : null
      };
      chrome.storage.local.set({ [PANEL_STORAGE_KEY]: state });
    }

    // State variables
    var dragStartX, dragStartY, initLeft, initTop;
    var savedLeft, savedTop;
    var isCollapsed = false;

    // Restore saved state
    chrome.storage.local.get(PANEL_STORAGE_KEY, function (result) {
      var savedState = result[PANEL_STORAGE_KEY];
      if (savedState) {
        panel.style.top = savedState.top + 'px';
        savedTop = savedState.top;
        if (savedState.left !== null) {
          panel.style.left = savedState.left + 'px';
          panel.style.right = '';
          savedLeft = savedState.left;
        } else {
          panel.style.left = '';
          savedLeft = panel.getBoundingClientRect().left;
        }
        if (savedState.collapsed) {
          panel.classList.add('jkn-collapsed');
        }
      } else {
        var r = panel.getBoundingClientRect();
        savedLeft = r.left;
        savedTop = r.top;
      }
    });

    // Toggle collapse/expand
    document.getElementById('jkn-toggle-btn').addEventListener('click', function () {
      isCollapsed = panel.classList.contains('jkn-collapsed');
      if (isCollapsed) {
        panel.classList.remove('jkn-collapsed');
        panel.style.left = savedLeft + 'px';
        panel.style.top = savedTop + 'px';
        panel.style.right = '';
        isCollapsed = false;
      } else {
        var r = panel.getBoundingClientRect();
        savedLeft = r.left;
        savedTop = r.top;
        panel.style.left = '';
        panel.style.right = '';
        panel.classList.add('jkn-collapsed');
        isCollapsed = true;
      }
      savePanelState();
    });

    // Drag
    var header = panel.querySelector('.jkn-bs-header');
    header.addEventListener('mousedown', function (e) {
      if (e.target.closest('.jkn-toggle-btn')) return;
      isCollapsed = panel.classList.contains('jkn-collapsed');
      var r = panel.getBoundingClientRect();
      initLeft = r.left;
      initTop = r.top;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      panel.classList.add('jkn-dragging');
      document.addEventListener('mousemove', onDrag);
      document.addEventListener('mouseup', stopDrag);
    });

    function onDrag(e) {
      var dx = e.clientX - dragStartX;
      var dy = e.clientY - dragStartY;

      if (isCollapsed) {
        panel.style.top = (initTop + dy) + 'px';
      } else {
        panel.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
        panel.style.left = initLeft + 'px';
        panel.style.top = initTop + 'px';
        panel.style.right = '';
      }
    }

    function stopDrag(e) {
      if (!isCollapsed) {
        var dx = e.clientX - dragStartX;
        var dy = e.clientY - dragStartY;
        var newLeft = initLeft + dx;
        var newTop = initTop + dy;
        panel.style.left = newLeft + 'px';
        panel.style.top = newTop + 'px';
        panel.style.transform = '';
        savedLeft = newLeft;
        savedTop = newTop;
      } else {
        savedTop = initTop + (e.clientY - dragStartY);
      }
      panel.classList.remove('jkn-dragging');
      document.removeEventListener('mousemove', onDrag);
      document.removeEventListener('mouseup', stopDrag);
      savePanelState();
    }
  }

  buildPanel();

  function ensurePanel() {
    if (!document.body) return;
    buildPanel();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensurePanel);
  } else {
    ensurePanel();
  }

  new MutationObserver(function () {
    ensurePanel();
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
