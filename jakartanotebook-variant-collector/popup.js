var STORAGE_KEY = 'jkn_variant_data';

var $ = function (id) { return document.getElementById(id); };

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

function formatPrice(num) {
  if (!num && num !== 0) return '';
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function unformatPrice(str) {
  return parseInt(String(str || '').replace(/[^0-9]/g, ''), 10) || 0;
}

function setStatus(msg) {
  $('status').textContent = msg;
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

async function renderList() {
  var data = await loadData();
  var keys = Object.keys(data);

  $('productCount').textContent = keys.length + ' produk';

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

    if (!item.sellingPrice || item.sellingPrice <= 0) {
      item.sellingPrice = calcSellingPrice(item.rawPrice);
    }

    var card = document.createElement('div');
    card.className = 'product-card';
    card.dataset.key = key;

    var indexNum = index + 1;

    var weightDisplay = item.weight ? item.weight + ' g' : '-';
    var stockDisplay = item.stock !== undefined ? item.stock : '-';
    var rawDisplay = item.rawPrice ? 'Rp' + formatPrice(item.rawPrice) : '-';
    var sellDisplay = item.sellingPrice ? formatPrice(item.sellingPrice) : '';

    var nameLen = (item.variant || '').length;
    var nameClass = 'variant-name' + (nameLen > 20 ? ' over' : '');
    var countClass = 'char-count' + (nameLen > 20 ? ' over' : '');

    card.innerHTML = [
      '<div class="card-header">',
      '  <span class="card-index">' + indexNum + '.</span>',
      '  <div class="name-wrap">',
      '    <input type="text" class="' + nameClass + '" value="' + escapeHtml(item.variant) + '" placeholder="Nama variasi" />',
      '    <span class="' + countClass + '">' + nameLen + '/20</span>',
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
    });

    nameInput.addEventListener('change', function () {
      data[key].variant = this.value || data[key].originalTitle;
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

renderList();
