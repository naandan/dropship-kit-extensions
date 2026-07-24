(() => {
  if (window.__JKN_BS_EXT__) return;
  window.__JKN_BS_EXT__ = true;

  var STORAGE_KEY = 'jkn_variant_data';
  var statusEl;

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/[-_/|·•]/g, '')
      .trim();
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

  async function pasteNames() {
    try {
      var result = await chrome.storage.local.get(STORAGE_KEY);
      var data = result[STORAGE_KEY];

      if (!data || Object.keys(data).length === 0) {
        statusEl.textContent = 'Tidak ada data';
        return;
      }

      var names = [];
      Object.keys(data).forEach(function (key) {
        var name = data[key].variant || data[key].originalTitle;
        if (name) names.push(name);
      });

      if (names.length === 0) {
        statusEl.textContent = 'Tidak ada nama';
        return;
      }

      var container = document.querySelector('.variation_single_body');
      if (!container) {
        statusEl.textContent = 'Container tidak ditemukan';
        return;
      }

      var added = 0;
      for (var i = 0; i < names.length; i++) {
        statusEl.textContent = 'Menambahkan ' + (i + 1) + '/' + names.length + '...';

        var input = container.querySelector(
          'input[autoid="add_variation_second_name_text0"], .com_input_box input.ant-input'
        );
        if (!input) continue;

        var maxlen = parseInt(input.getAttribute('maxlength')) || 20;
        setValue(input, names[i].slice(0, maxlen));
        await new Promise(function (r) { setTimeout(r, 50); });
        dispatchEnter(input);
        added++;
        await new Promise(function (r) { setTimeout(r, 300); });
      }

      statusEl.textContent = added > 0 ? added + ' Ditambahkan' : 'Gagal tambah';
    } catch (err) {
      console.error('Paste Names Error:', err);
      statusEl.textContent = 'Gagal tempel nama';
    }
  }

  async function pasteData() {
    try {
      var result = await chrome.storage.local.get(STORAGE_KEY);
      var data = result[STORAGE_KEY];

      if (!data || Object.keys(data).length === 0) {
        statusEl.textContent = 'Tidak ada data';
        return;
      }

      var items = Object.keys(data).map(function (key) {
        var item = data[key];
        if (!item.sellingPrice || item.sellingPrice <= 0) {
          item.sellingPrice = calcSellingPrice(item.rawPrice);
        }
        return {
          normName: normalize(item.variant || item.originalTitle),
          item: item
        };
      });

      var rows = document.querySelectorAll('tr.vxe-body--row');
      if (rows.length === 0) {
        statusEl.textContent = 'Tabel tidak ditemukan';
        return;
      }

      var updated = 0;
      for (var i = 0; i < rows.length; i++) {
        var rowName = rows[i].querySelector('td:nth-child(2)')?.innerText?.trim();
        if (!rowName) continue;

        var normRowName = normalize(rowName);
        var match = null;

        for (var j = 0; j < items.length; j++) {
          if (items[j].normName === normRowName) {
            match = items[j].item;
            break;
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

      statusEl.textContent = updated > 0 ? updated + ' Di-tempel' : '0 Di-tempel (Beda nama)';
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

    var panel = document.createElement('div');
    panel.id = 'jkn-bs-panel';
    panel.innerHTML = [
      '<div class="jkn-bs-title">JN Collector</div>',
      '<button id="jkn-paste-names" class="jkn-btn-primary">Tempel Nama</button>',
      '<button id="jkn-paste-data" class="jkn-btn-primary">Tempel Data</button>',
      '<button id="jkn-clear" class="jkn-btn-danger">Bersihkan</button>',
      '<div id="jkn-bs-status">Siap</div>'
    ].join('');
    document.body.appendChild(panel);

    var style = document.createElement('style');
    style.textContent = [
      '#jkn-bs-panel {',
      '  position: fixed; top: 120px; right: 20px; width: 160px;',
      '  background: #ffffff; border: 2px solid #2563eb; border-radius: 8px;',
      '  padding: 12px; z-index: 2147483647;',
      '  box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1);',
      '  font-family: -apple-system, BlinkMacSystemFont, sans-serif;',
      '}',
      '.jkn-bs-title {',
      '  font-size: 13px; font-weight: 700; margin-bottom: 10px;',
      '  text-align: center; color: #2563eb; cursor: grab; user-select: none;',
      '}',
      '#jkn-bs-panel button {',
      '  width: 100%; height: 34px; margin-bottom: 8px; border: none;',
      '  border-radius: 6px; cursor: pointer; color: #fff;',
      '  font-weight: 600; font-size: 12px; transition: all 0.2s;',
      '}',
      '.jkn-btn-primary { background: #2563eb; }',
      '.jkn-btn-primary:hover { background: #1d4ed8; transform: translateY(-1px); }',
      '.jkn-btn-danger { background: #dc2626; }',
      '.jkn-btn-danger:hover { background: #b91c1c; transform: translateY(-1px); }',
      '.jkn-dragging { cursor: grabbing !important; opacity: 0.9; }',
      '#jkn-bs-status {',
      '  font-size: 11px; text-align: center; color: #2563eb;',
      '  margin-top: 6px; font-weight: bold; padding-top: 4px;',
      '  border-top: 1px dashed #93c5fd;',
      '}'
    ].join('\n');
    document.head.appendChild(style);

    statusEl = document.getElementById('jkn-bs-status');
    document.getElementById('jkn-paste-names').onclick = pasteNames;
    document.getElementById('jkn-paste-data').onclick = pasteData;
    document.getElementById('jkn-clear').onclick = clearData;

    var dragStartX, dragStartY, panelLeft, panelTop;
    var title = panel.querySelector('.jkn-bs-title');
    title.addEventListener('mousedown', function (e) {
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      panelLeft = panel.offsetLeft;
      panelTop = panel.offsetTop;
      panel.classList.add('jkn-dragging');
      document.addEventListener('mousemove', onDrag);
      document.addEventListener('mouseup', stopDrag);
    });

    function onDrag(e) {
      panel.style.left = (panelLeft + e.clientX - dragStartX) + 'px';
      panel.style.top = (panelTop + e.clientY - dragStartY) + 'px';
      panel.style.right = 'auto';
    }

    function stopDrag() {
      panel.classList.remove('jkn-dragging');
      document.removeEventListener('mousemove', onDrag);
      document.removeEventListener('mouseup', stopDrag);
    }
  }

  buildPanel();

  new MutationObserver(function () {
    buildPanel();
  }).observe(document.body, { childList: true, subtree: true });
})();
