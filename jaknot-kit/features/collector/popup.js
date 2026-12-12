var STORAGE_KEY = 'jkn_variant_data';

var $ = function (id) { return document.getElementById(id); };

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[-_/|·•]/g, '')
    .trim();
}

function hasDuplicateVariant(name, data, currentKey) {
  var normalizedName = normalize(name);
  if (!normalizedName) return false;

  return Object.keys(data).some(function (key) {
    if (key === currentKey) return false;
    var item = data[key];
    return normalize(item.variant || item.originalTitle) === normalizedName;
  });
}

function refreshDuplicateStates(data) {
  document.querySelectorAll('.product-card').forEach(function (card) {
    var input = card.querySelector('.variant-name');
    var warning = card.querySelector('.duplicate-warning');
    var isDuplicate = hasDuplicateVariant(input.value || data[card.dataset.key].originalTitle, data, card.dataset.key);
    input.classList.toggle('duplicate', isDuplicate);
    warning.classList.toggle('hidden', !isDuplicate);
  });
}

function formatPrice(num) {
  if (!num && num !== 0) return '';
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function unformatPrice(str) {
  return parseInt(String(str || '').replace(/[^0-9]/g, ''), 10) || 0;
}

function setStatus(msg) {
  $('status').innerHTML = '<span class="status-dot"></span> ' + msg;
}

function showEmpty(visible) {
  $('emptyState').classList.toggle('hidden', !visible);
  $('productList').classList.toggle('hidden', visible);
  $('actionBar').classList.toggle('hidden', visible);
}

async function loadData() {
  var result = await chrome.storage.local.get(STORAGE_KEY);
  return result[STORAGE_KEY] || {};
}

async function saveData(data) {
  await chrome.storage.local.set({ [STORAGE_KEY]: data });
}

function displayPriceRule(rule) {
  var grid = $('ruleGrid');
  grid.innerHTML = '';
  rule.tiers.forEach(function (tier, index) {
    var isLast = index === rule.tiers.length - 1;
    var row = document.createElement('div');
    row.className = 'rule-row';

    var label = document.createElement('span');
    label.textContent = isLast ? 'Di atas batas' : 'Sampai Rp';
    row.appendChild(label);

    if (isLast) {
      var unlimited = document.createElement('span');
      unlimited.className = 'rule-unlimited';
      unlimited.textContent = 'Tanpa batas';
      row.appendChild(unlimited);
    } else {
      var maxInput = document.createElement('input');
      maxInput.type = 'number';
      maxInput.min = '1';
      maxInput.step = '1';
      maxInput.className = 'tier-max';
      maxInput.value = tier.maxPrice;
      maxInput.setAttribute('aria-label', 'Batas harga rentang ' + (index + 1));
      row.appendChild(maxInput);
    }

    var mode = document.createElement('select');
    mode.className = 'tier-mode';
    mode.setAttribute('aria-label', 'Rumus rentang harga ' + (index + 1));
    mode.innerHTML = '<option value="multiply">Kali</option><option value="add">Tambah</option>';
    mode.value = tier.mode;
    row.appendChild(mode);

    var value = document.createElement('input');
    value.type = 'number';
    value.min = '0';
    value.step = 'any';
    value.className = 'tier-value';
    value.value = tier.value;
    value.setAttribute('aria-label', 'Nilai rumus rentang harga ' + (index + 1));
    row.appendChild(value);

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-tier-btn';
    remove.textContent = 'Hapus';
    remove.setAttribute('aria-label', 'Hapus rentang harga ' + (index + 1));
    remove.disabled = rule.tiers.length === 1;
    remove.addEventListener('click', function () {
      var updatedRule = readPriceRuleForm();
      updatedRule.tiers.splice(index, 1);
      displayPriceRule(updatedRule);
    });
    row.appendChild(remove);
    grid.appendChild(row);
  });
  $('roundingStep').value = rule.roundingStep;
  $('roundingAdjustment').value = rule.roundingAdjustment;
}

function readPriceRuleForm() {
  var rows = $('ruleGrid').querySelectorAll('.rule-row');
  var tiers = Array.prototype.map.call(rows, function (row, index) {
    var maxInput = row.querySelector('.tier-max');
    return {
      maxPrice: maxInput ? Number(maxInput.value) : null,
      mode: row.querySelector('.tier-mode').value,
      value: Number(row.querySelector('.tier-value').value)
    };
  });
  return {
    tiers: tiers,
    roundingStep: Number($('roundingStep').value),
    roundingAdjustment: Number($('roundingAdjustment').value)
  };
}

function addPriceTier() {
  var rule = readPriceRuleForm();
  var lastTier = rule.tiers[rule.tiers.length - 1];
  var previousTier = rule.tiers.length > 1 ? rule.tiers[rule.tiers.length - 2] : null;
  var nextMax = previousTier ? previousTier.maxPrice + 500000 : 500000;
  if (!Number.isSafeInteger(nextMax) || nextMax <= (previousTier ? previousTier.maxPrice : 0)) {
    setStatus('Tidak bisa menambah rentang: batas harga terlalu besar');
    return;
  }
  rule.tiers.splice(rule.tiers.length - 1, 0, {
    maxPrice: nextMax,
    mode: lastTier.mode,
    value: lastTier.value
  });
  displayPriceRule(rule);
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

async function renderList() {
  var values = await chrome.storage.local.get([STORAGE_KEY, JknPriceRule.storageKey]);
  var data = values[STORAGE_KEY] || {};
  var priceRule = JknPriceRule.normalize(values[JknPriceRule.storageKey]);
  displayPriceRule(priceRule);
  var keys = getOrderedKeys(data);

  $('productCount').textContent = keys.length;
  $('productCountBadge').textContent = keys.length;

  if (keys.length === 0) {
    showEmpty(true);
    return;
  }

  showEmpty(false);
  var list = $('productList');
  list.innerHTML = '';

  var frag = document.createDocumentFragment();

  keys.forEach(function (key, index) {
    var item = data[key];

    var sellingPrice = item.sellingPrice > 0
      ? item.sellingPrice
      : JknPriceRule.calculate(item.rawPrice, priceRule);

    var card = document.createElement('div');
    card.className = 'product-card';
    card.dataset.key = key;

    var indexNum = index + 1;

    var weightDisplay = item.weight ? item.weight + ' g' : '-';
    var stockDisplay = item.stock !== undefined ? item.stock : '-';
    var rawDisplay = item.rawPrice ? 'Rp' + formatPrice(item.rawPrice) : '-';
    var sellDisplay = sellingPrice ? formatPrice(sellingPrice) : '';

    var nameLen = (item.variant || '').length;
    var nameClass = 'variant-name' + (nameLen > 20 ? ' over' : '');
    var duplicateName = hasDuplicateVariant(item.variant || item.originalTitle, data, key);
    if (duplicateName) nameClass += ' duplicate';
    var countClass = 'char-count' + (nameLen > 20 ? ' over' : '');

    card.innerHTML = [
      '<div class="card-header">',
      '  <span class="card-index">' + indexNum + '.</span>',
      '  <div class="name-wrap">',
      '    <input type="text" class="' + nameClass + '" value="' + escapeHtml(item.variant) + '" placeholder="Nama variasi" />',
      '    <span class="' + countClass + '">' + nameLen + '/20</span>',
      '    <span class="duplicate-warning' + (duplicateName ? '' : ' hidden') + '">Duplikat</span>',
      '  </div>',
      '  <button class="btn-delete" title="Hapus">&times;</button>',
      '</div>',
      '<div class="card-body">',
      '  <div class="field"><span class="field-label">SKU:</span><span class="field-value">' + escapeHtml(item.sku) + '</span></div>',
      '  <div class="field"><span class="field-label">JN:</span><span class="field-value">' + rawDisplay + '</span></div>',
      '  <div class="field"><span class="field-label">Jual:</span><input type="text" class="selling-price" value="' + sellDisplay + '" inputmode="numeric" /></div>',
      '  <div class="field"><span class="field-label">Stok:</span><span class="field-value">' + stockDisplay + '</span></div>',
      '  <div class="field"><span class="field-label">Berat:</span><span class="field-value">' + weightDisplay + '</span></div>',
      '  <div class="field" style="grid-column: span 2;"><span class="field-label">Dimensi:</span><span class="field-value">' + escapeHtml(item.dimensions || '-') + '</span></div>',
      '</div>'
    ].join('\n');

    var nameInput = card.querySelector('.variant-name');
    var priceInput = card.querySelector('.selling-price');
    var deleteBtn = card.querySelector('.btn-delete');

    var countEl = card.querySelector('.char-count');

    nameInput.addEventListener('input', function () {
      var len = this.value.length;
      countEl.textContent = len + '/20';
      if (len > 20) {
        this.classList.add('over');
        countEl.classList.add('over');
      } else {
        this.classList.remove('over');
        countEl.classList.remove('over');
      }
      data[key].variant = this.value;
      refreshDuplicateStates(data);
    });

    nameInput.addEventListener('change', function () {
      data[key].variant = this.value || data[key].originalTitle;
      this.value = data[key].variant;
      refreshDuplicateStates(data);
      saveData(data);
      setStatus('Nama variasi diupdate');
    });

    priceInput.addEventListener('change', function () {
      var val = unformatPrice(this.value);
      data[key].sellingPrice = val;
      this.value = val ? formatPrice(val) : '';
      saveData(data);
      setStatus('Harga jual diupdate');
    });

    priceInput.addEventListener('focus', function () {
      this.value = unformatPrice(this.value).toString();
    });

    priceInput.addEventListener('blur', function () {
      var val = unformatPrice(this.value);
      this.value = val ? formatPrice(val) : '';
    });

    deleteBtn.addEventListener('click', async function () {
      delete data[key];
      await saveData(data);
      setStatus('Produk dihapus');
      renderList();
    });

    frag.appendChild(card);
  });

  list.appendChild(frag);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

$('clearAllBtn').addEventListener('click', async function () {
  await chrome.storage.local.remove([STORAGE_KEY]);
  setStatus('Semua data dibersihkan');
  renderList();
});

$('togglePriceSettings').addEventListener('click', function () {
  var panel = $('priceSettingsPanel');
  var expanded = panel.classList.toggle('hidden') === false;
  this.setAttribute('aria-expanded', String(expanded));
});

$('addPriceTier').addEventListener('click', addPriceTier);

$('savePriceSettings').addEventListener('click', async function () {
  var rule = readPriceRuleForm();
  var error = JknPriceRule.validate(rule);
  if (error) {
    setStatus(error);
    return;
  }
  await chrome.storage.local.set({ [JknPriceRule.storageKey]: rule });
  setStatus('Aturan harga disimpan');
  renderList();
});

$('resetPriceSettings').addEventListener('click', async function () {
  var rule = JknPriceRule.defaults();
  displayPriceRule(rule);
  await chrome.storage.local.set({ [JknPriceRule.storageKey]: rule });
  setStatus('Aturan harga dikembalikan ke default');
  renderList();
});

$('exportCsvBtn').addEventListener('click', async function () {
  var values = await chrome.storage.local.get([STORAGE_KEY, JknPriceRule.storageKey]);
  var data = values[STORAGE_KEY] || {};
  var priceRule = JknPriceRule.normalize(values[JknPriceRule.storageKey]);
  var keys = getOrderedKeys(data);
  if (keys.length === 0) {
    setStatus('Tidak ada data untuk di-export');
    return;
  }

  var csv = '\uFEFF';
  csv += 'No,Variant,SKU,Harga JN,Harga Jual,Stok,Berat (g),Dimensi,URL\n';

  keys.forEach(function (key, index) {
    var item = data[key];
    if (!item.sellingPrice || item.sellingPrice <= 0) {
      item.sellingPrice = JknPriceRule.calculate(item.rawPrice, priceRule);
    }
    var row = [
      index + 1,
      '"' + (item.variant || '').replace(/"/g, '""') + '"',
      '"' + (item.sku || '').replace(/"/g, '""') + '"',
      item.rawPrice || 0,
      item.sellingPrice || 0,
      item.stock !== undefined ? item.stock : 0,
      item.weight || 0,
      '"' + (item.dimensions || '').replace(/"/g, '""') + '"',
      item.url || ''
    ].join(',');
    csv += row + '\n';
  });

  var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'variant-collector-' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
  URL.revokeObjectURL(url);
  setStatus(keys.length + ' produk di-export ke CSV');
});

$('addAllBtn').addEventListener('click', async function () {
  var data = await loadData();
  var keys = getOrderedKeys(data);
  if (keys.length === 0) {
    setStatus('Tidak ada data');
    return;
  }

  var lines = [];
  keys.forEach(function (key) {
    var item = data[key];
    var name = item.variant || item.originalTitle || '';
    if (name) lines.push(name);
  });

  if (lines.length === 0) {
    setStatus('Tidak ada varian');
    return;
  }

  try {
    await navigator.clipboard.writeText(lines.join('\n'));
    setStatus(lines.length + ' varian tersalin ke clipboard');
  } catch (err) {
    setStatus('Gagal copy ke clipboard');
  }
});

renderList();
