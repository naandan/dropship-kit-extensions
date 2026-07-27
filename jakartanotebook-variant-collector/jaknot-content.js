(() => {
  if (window.__JKN_VC_EXT__) return;
  window.__JKN_VC_EXT__ = true;

  const STORAGE_KEY = 'jkn_variant_data';

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/[-_/|·•]/g, '')
      .trim();
  }

  function isProductPage() {
    return /^\/p\//.test(window.location.pathname);
  }

  function parseWeightToGrams(text) {
    var match = String(text || '').match(/([\d.]+)\s*(kg|kgs|g|gr|gram)?/i);
    if (!match) return 0;
    var value = parseFloat(match[1]);
    if (isNaN(value)) return 0;
    var unit = (match[2] || 'kg').toLowerCase();
    if (unit === 'kg' || unit === 'kgs') {
      return Math.round(value * 1000);
    }
    return Math.round(value);
  }

  function scrapeStock() {
    var branches = document.querySelectorAll('[data-stock-remaining-zero]');
    for (var i = 0; i < branches.length; i++) {
      var divs = branches[i].querySelectorAll('div');
      for (var j = 0; j < divs.length; j++) {
        if (divs[j].textContent.trim() === 'Tersedia') return 399;
      }
    }
    return 0;
  }

  function parsePrice(text) {
    return parseInt(String(text || '').replace(/[^0-9]/g, ''), 10) || 0;
  }

  function getTextByLabel(label) {
    var all = document.querySelectorAll('span, div');
    for (var i = 0; i < all.length; i++) {
      if (all[i].textContent.trim() === label) {
        var next = all[i].nextElementSibling;
        if (next) return next.textContent.trim();
      }
    }
    return '';
  }

  function scrapeProduct() {
    var h1 = document.querySelector('h1');
    var title = h1 ? h1.textContent.trim() : '';

    var sku = getTextByLabel('SKU');

    var priceEl = document.querySelector('.sc-hxOtrs');
    var rawPrice = priceEl ? parsePrice(priceEl.textContent) : 0;

    var weightText = getTextByLabel('Berat Produk');
    var weightGrams = parseWeightToGrams(weightText);

    var dimensions = getTextByLabel('Dimensi Kemasan');
    var stock = scrapeStock();

    return {
      originalTitle: title,
      sku: sku,
      rawPrice: rawPrice,
      weight: weightGrams,
      dimensions: dimensions,
      stock: stock,
      url: window.location.href
    };
  }

  async function addProduct() {
    var product = scrapeProduct();
    if (!product.originalTitle || !product.sku) {
      showToast('Gagal membaca data produk');
      return;
    }

    var key = normalize(product.originalTitle);

    var result = await chrome.storage.local.get(STORAGE_KEY);
    var data = result[STORAGE_KEY] || {};

    if (data[key]) {
      showToast('Produk sudah ada di koleksi');
      return;
    }

    data[key] = {
      variant: product.originalTitle,
      originalTitle: product.originalTitle,
      sku: product.sku,
      rawPrice: product.rawPrice,
      sellingPrice: 0,
      weight: product.weight,
      dimensions: product.dimensions,
      stock: product.stock,
      url: product.url
    };

    await chrome.storage.local.set({ [STORAGE_KEY]: data });
    showToast('Produk tersimpan');
  }

  function showToast(message) {
    var existing = document.getElementById('jkn-toast');
    if (existing) existing.remove();

    var toast = document.createElement('div');
    toast.id = 'jkn-toast';
    toast.textContent = message;
    toast.style.cssText = [
      'position:fixed',
      'bottom:24px',
      'right:24px',
      'padding:10px 18px',
      'background:#16a34a',
      'color:#fff',
      'border-radius:8px',
      'font-size:13px',
      'font-weight:600',
      'z-index:2147483647',
      'box-shadow:0 8px 24px rgba(0,0,0,0.18)',
      'font-family:-apple-system,BlinkMacSystemFont,sans-serif',
      'transition:opacity 0.3s'
    ].join(';');
    document.body.appendChild(toast);

    setTimeout(function () {
      toast.style.opacity = '0';
      setTimeout(function () { toast.remove(); }, 300);
    }, 2000);
  }

  function injectButton() {
    if (!isProductPage()) return;
    if (document.getElementById('jkn-add-btn')) return;

    var btn = document.createElement('button');
    btn.id = 'jkn-add-btn';
    btn.textContent = 'Add to Collector';
    btn.style.cssText = [
      'position:fixed',
      'top:120px',
      'right:18px',
      'z-index:2147483647',
      'padding:10px 16px',
      'background:#2563eb',
      'color:#fff',
      'border:none',
      'border-radius:8px',
      'font-size:13px',
      'font-weight:600',
      'cursor:pointer',
      'box-shadow:0 6px 20px rgba(37,99,235,0.35)',
      'font-family:-apple-system,BlinkMacSystemFont,sans-serif',
      'transition:all 0.2s',
      'letter-spacing:0.3px'
    ].join(';');
    btn.addEventListener('mouseenter', function () {
      btn.style.background = '#1d4ed8';
      btn.style.transform = 'translateY(-1px)';
    });
    btn.addEventListener('mouseleave', function () {
      btn.style.background = '#2563eb';
      btn.style.transform = '';
    });
    btn.addEventListener('click', addProduct);
    document.body.appendChild(btn);
  }

  function injectGalleryCopyButton() {
    var imgEl = document.querySelector('.GalleryPopup___StyledImg-sc-i4mhy-4');
    var container = imgEl ? imgEl.closest('[class*="StyledDiv4"]') : null;

    if (!container) {
      var existing = document.getElementById('jkn-copy-link-btn');
      if (existing) existing.remove();
      return;
    }

    if (document.getElementById('jkn-copy-link-btn')) return;

    var btn = document.createElement('button');
    btn.id = 'jkn-copy-link-btn';
    btn.textContent = 'Salin Link';
    btn.style.cssText = [
      'position:absolute',
      'bottom:16px',
      'right:16px',
      'z-index:10',
      'padding:8px 14px',
      'background:rgba(0,0,0,0.65)',
      'color:#fff',
      'border:none',
      'border-radius:6px',
      'font-size:12px',
      'font-weight:600',
      'cursor:pointer',
      'font-family:-apple-system,BlinkMacSystemFont,sans-serif',
      'backdrop-filter:blur(4px)',
      'transition:background 0.2s'
    ].join(';');

    btn.addEventListener('mouseenter', function () {
      btn.style.background = 'rgba(0,0,0,0.8)';
    });
    btn.addEventListener('mouseleave', function () {
      btn.style.background = 'rgba(0,0,0,0.65)';
    });

    btn.addEventListener('click', function () {
      var img = container.querySelector('img');
      if (img && img.src) {
        navigator.clipboard.writeText(img.src)
          .then(function () {
            btn.textContent = 'Tersalin';
            btn.style.background = '#16a34a';
            setTimeout(function () {
              btn.textContent = 'Salin Link';
              btn.style.background = 'rgba(0,0,0,0.65)';
            }, 1500);
          })
          .catch(function () {
            btn.textContent = 'Gagal';
            btn.style.background = '#dc2626';
            setTimeout(function () {
              btn.textContent = 'Salin Link';
              btn.style.background = 'rgba(0,0,0,0.65)';
            }, 1500);
          });
      }
    });

    if (window.getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }

    container.appendChild(btn);
  }

  function syncButton() {
    var btn = document.getElementById('jkn-add-btn');
    if (isProductPage()) {
      injectButton();
    } else {
      if (btn) btn.remove();
    }
  }

  injectButton();

  new MutationObserver(function () {
    syncButton();
    injectGalleryCopyButton();
  }).observe(document.body, { childList: true, subtree: true });

  var origPushState = history.pushState;
  history.pushState = function () {
    origPushState.apply(this, arguments);
    syncButton();
  };

  var origReplaceState = history.replaceState;
  history.replaceState = function () {
    origReplaceState.apply(this, arguments);
    syncButton();
  };

  window.addEventListener('popstate', syncButton);
})();
