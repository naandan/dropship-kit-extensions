/* Dropship Kit: fitur dibungkus agar tidak bentrok dengan fitur lain. */
(function () {
(() => {
  if (window.__JKN_VC_EXT__) return;
  window.__JKN_VC_EXT__ = true;

  const STORAGE_KEY = 'jkn_variant_data';
  const GRAPHQL_URL = 'https://graphql.jakartanotebook.com/graphql/v3';
  const PRODUCT_QUERY = [
    'query ProductDetailPageData($productIDWithPrefix: String!) {',
    '  productById(id: $productIDWithPrefix) {',
    '    id',
    '    name',
    '    weight { unit value }',
    '    skus {',
    '      id',
    '      slug',
    '      color { name }',
    '      stockAvailabilities { name isAvailable text type shoppingLocationId }',
    '      stocks { branchId stockRemaining }',
    '    }',
    '  }',
    '}'
  ].join('\n');
  const ALLOWED_BRANCHES = [
    'Gudang Online Jakarta Barat',
    'Jaknot Benhil',
    'Jaknot Central Park Mall',
    'Jaknot Kelapa Gading',
    'Jaknot Tangerang',
    'Jaknot Cikupa'
  ];
  const MAX_COLLECTED_STOCK = 399;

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

  function getPageData() {
    var nextData = document.getElementById('__NEXT_DATA__');
    if (!nextData) return null;
    try {
      return JSON.parse(nextData.textContent);
    } catch (error) {
      console.warn('JN Variant Collector: gagal membaca data halaman', error);
      return null;
    }
  }

  function findProductId(pageData, title) {
    var pathname = window.location.pathname.replace(/\/+$/, '');
    var pathSlug = pathname.split('/').pop();
    var pageProps = pageData && pageData.props && pageData.props.pageProps;
    var pending = pageProps ? [pageProps] : [];
    var visited = 0;

    while (pending.length && visited < 10000) {
      var current = pending.pop();
      visited++;
      if (!current || typeof current !== 'object') continue;

      if (typeof current.productIDWithPrefix === 'string') return current.productIDWithPrefix;
      if (typeof current.productId === 'string') return current.productId;

      if (typeof current.id === 'string') {
        if (current.canonicalSlug === pathSlug ||
            (current.__typename === 'Product' && current.name === title)) {
          return current.id;
        }
      }

      var keys = Object.keys(current);
      for (var i = 0; i < keys.length; i++) {
        var value = current[keys[i]];
        if (value && typeof value === 'object') pending.push(value);
      }
    }

    var pathParts = pathname.split('/');
    for (var p = 0; p < pathParts.length; p++) {
      if (/^[A-Za-z0-9]{6}$/.test(pathParts[p])) return pathParts[p];
    }
    return '';
  }

  function parseAvailabilityCount(availability) {
    if (/\bsisa\b/i.test(String(availability.text || ''))) return 0;
    if (availability.type === 'TERSEDIA' || /^Tersedia\b/i.test(String(availability.text || ''))) {
      return MAX_COLLECTED_STOCK;
    }
    return 0;
  }

  function getStock(sku) {
    var availabilities = Array.isArray(sku.stockAvailabilities) ? sku.stockAvailabilities : [];

    for (var i = 0; i < availabilities.length; i++) {
      var availability = availabilities[i];
      if (ALLOWED_BRANCHES.indexOf(availability.name) === -1 || !availability.isAvailable) continue;
      if (parseAvailabilityCount(availability) >= MAX_COLLECTED_STOCK) return MAX_COLLECTED_STOCK;
    }

    return 0;
  }

  async function fetchProductData(productId) {
    var response = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        operationName: 'ProductDetailPageData',
        variables: { productIDWithPrefix: productId },
        query: PRODUCT_QUERY
      })
    });
    if (!response.ok) {
      throw new Error('GraphQL JakartaNotebook merespons HTTP ' + response.status);
    }

    var result = await response.json();
    if (Array.isArray(result.errors) && result.errors.length) {
      throw new Error(result.errors[0].message || 'Query GraphQL JakartaNotebook gagal');
    }
    var product = result.data && result.data.productById;
    if (!product || !Array.isArray(product.skus) || product.skus.length === 0) {
      throw new Error('Data produk/SKU tidak ditemukan dari GraphQL');
    }
    return product;
  }

  function findProductSku(product, scrapedSku) {
    if (scrapedSku) {
      var normalizedSku = scrapedSku.trim().toLowerCase();
      for (var i = 0; i < product.skus.length; i++) {
        if (String(product.skus[i].id).trim().toLowerCase() === normalizedSku) return product.skus[i];
      }
    }

    if (product.skus.length === 1) return product.skus[0];

    var path = window.location.pathname.toLowerCase();
    for (var s = 0; s < product.skus.length; s++) {
      var sku = product.skus[s];
      if ((sku.slug && path.indexOf(String(sku.slug).toLowerCase()) !== -1) ||
          (sku.color && sku.color.name && path.endsWith(String(sku.color.name).toLowerCase()))) {
        return sku;
      }
    }
    throw new Error('SKU halaman tidak cocok dengan data GraphQL');
  }

  function parsePrice(text) {
    return parseInt(String(text || '').replace(/[^0-9]/g, ''), 10) || 0;
  }

  function getCurrentColorName() {
    function looksLikeColorName(value) {
      var clean = String(value || '').trim();
      if (!clean || clean.length < 3 || clean.length > 40) return false;
      if (/^(pilih|select|text|button|variant|warna|color|ukuran|size|opsi)$/i.test(clean)) return false;
      if (/[0-9]{2,}/.test(clean)) return false;
      return true;
    }

    var labels = document.querySelectorAll('span');
    for (var labelIndex = 0; labelIndex < labels.length; labelIndex++) {
      if (!/^warna\s*:?\s*$/i.test(labels[labelIndex].textContent.trim())) continue;
      var value = labels[labelIndex].nextElementSibling;
      var currentColor = value ? value.textContent.trim() : '';
      if (looksLikeColorName(currentColor)) return currentColor;
    }

    var path = window.location.pathname.toLowerCase();
    var pathMatch = path.match(/(?:^|[-_/])([a-z0-9]+(?:\s+[a-z0-9]+)*)$/);
    if (pathMatch && !/^(p|product|category|search|checkout|cart)$/i.test(pathMatch[1])) {
      var slugColor = pathMatch[1].replace(/[_-]+/g, ' ').trim();
      if (looksLikeColorName(slugColor) && !/^p$/.test(slugColor)) return slugColor;
    }

    var all = document.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var text = (el.textContent || '').trim();
      if (!/\b(?:warna|color)\b/i.test(text)) continue;
      var labelValue = text.replace(/^.*?\b(?:warna|color)\b\s*[:\-]?\s*/i, '').trim();
      if (looksLikeColorName(labelValue)) return labelValue;
      var container = el.closest('div, li, section, span, label, p');
      var focusCandidates = container ? container.querySelectorAll('button, div, li, span, label, a, input, [role="button"]') : [];
      for (var j = 0; j < focusCandidates.length; j++) {
        var candidate = focusCandidates[j];
        var selected = candidate.getAttribute('aria-selected') === 'true' ||
          candidate.getAttribute('aria-checked') === 'true' ||
          candidate.getAttribute('data-selected') === 'true' ||
          candidate.classList.contains('selected') ||
          candidate.classList.contains('active') ||
          candidate.classList.contains('current') ||
          candidate.classList.contains('is-selected') ||
          candidate.classList.contains('is-active');
        if (!selected) continue;
        var candidateText = (candidate.textContent || candidate.getAttribute('aria-label') || candidate.getAttribute('title') || '').trim();
        if (looksLikeColorName(candidateText)) return candidateText;
      }
    }

    var matchers = document.querySelectorAll(
      '[data-color-name], [data-color], [data-variant-name], [data-name], .selected-color, .color-name,' +
      '.swatch, .variant-item, .option-item, [class*="color"], [class*="warna"],' +
      'button[aria-label], button[title], [aria-pressed="true"], [aria-current="true"]'
    );

    for (var k = 0; k < matchers.length; k++) {
      var matcher = matchers[k];
      var colorName = matcher.getAttribute('data-color-name') ||
        matcher.getAttribute('data-color') ||
        matcher.getAttribute('data-name') ||
        matcher.getAttribute('data-variant-name') ||
        matcher.getAttribute('aria-label') ||
        matcher.getAttribute('title') ||
        matcher.textContent;
      if (!looksLikeColorName(colorName)) continue;
      if (matcher.getAttribute('aria-pressed') === 'true' ||
          matcher.getAttribute('aria-selected') === 'true' ||
          matcher.getAttribute('aria-checked') === 'true' ||
          matcher.classList.contains('selected') ||
          matcher.classList.contains('active') ||
          matcher.classList.contains('is-selected') ||
          matcher.classList.contains('is-active')) {
        return String(colorName).trim();
      }
    }

    return '';
  }

  function appendColorToTitle(title, colorName) {
    var cleanTitle = String(title || '').trim();
    var cleanColor = String(colorName || '').trim();
    if (!cleanTitle) return cleanColor;
    if (!cleanColor) return cleanTitle;

    var normalizedColor = cleanColor.toLowerCase();
    var trailingPatterns = [
      new RegExp('\\s*[-–—:]\\s*' + normalizedColor.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + '\\s*$', 'i'),
      new RegExp('\\s*\\|\\s*' + normalizedColor.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + '\\s*$', 'i')
    ];

    if (trailingPatterns.some(function (pattern) { return pattern.test(cleanTitle); })) {
      return cleanTitle;
    }

    return cleanTitle + ' - ' + cleanColor;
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
    var colorName = getCurrentColorName();

    var sku = getTextByLabel('SKU');

    var priceEl = null;
    var priceCandidates = document.querySelectorAll('span, div');
    for (var p = 0; p < priceCandidates.length; p++) {
      var priceText = priceCandidates[p].textContent.trim();
      if (/^Rp\s*[\d.,]+$/.test(priceText)) {
        priceEl = priceCandidates[p];
        break;
      }
    }
    var rawPrice = priceEl ? parsePrice(priceEl.textContent) : 0;

    var weightText = getTextByLabel('Berat Produk');
    var weightGrams = parseWeightToGrams(weightText);

    var dimensions = getTextByLabel('Dimensi Kemasan');
    return {
      originalTitle: title,
      colorName: colorName,
      sku: sku,
      rawPrice: rawPrice,
      weight: weightGrams,
      dimensions: dimensions,
      url: window.location.href
    };
  }

  function nextOrder(data) {
    var maxOrder = 0;
    var keys = Object.keys(data);
    for (var i = 0; i < keys.length; i++) {
      var order = data[keys[i]].order;
      if (typeof order === 'number') {
        if (order >= maxOrder) maxOrder = order + 1;
      } else if (i + 1 >= maxOrder) {
        maxOrder = i + 2;
      }
    }
    return maxOrder;
  }

  async function addProduct() {
    var product = scrapeProduct();
    try {
      var productId = findProductId(getPageData(), product.originalTitle);
      if (!productId) throw new Error('ID produk tidak ditemukan di halaman');
      var graphqlProduct = await fetchProductData(productId);
      var graphqlSku = findProductSku(graphqlProduct, product.sku);
      var currentColorName = product.colorName || (graphqlSku && graphqlSku.color && graphqlSku.color.name) || '';
      product.originalTitle = appendColorToTitle(
        product.originalTitle || graphqlProduct.name || '',
        currentColorName
      );
      product.sku = product.sku || graphqlSku.id;
      product.stock = getStock(graphqlSku);
      if (!product.weight && graphqlProduct.weight) {
        product.weight = parseWeightToGrams(graphqlProduct.weight.value + ' ' + graphqlProduct.weight.unit);
      }
      if (!product.originalTitle) throw new Error('Nama produk tidak ditemukan');
      if (!product.sku) throw new Error('SKU produk tidak ditemukan');
    } catch (error) {
      console.error('JN Variant Collector: gagal mengambil data stok GraphQL', error);
      showToast(error.message || 'Gagal mengambil data stok', true);
      return;
    }

    var key = normalize(product.originalTitle);

    var result = await chrome.storage.local.get(STORAGE_KEY);
    var data = result[STORAGE_KEY] || {};

    if (data[key]) {
      showToast('Produk sudah ada di koleksi', true);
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
      url: product.url,
      order: nextOrder(data)
    };

    await chrome.storage.local.set({ [STORAGE_KEY]: data });
    showToast('Produk tersimpan');
  }

  function injectStyles() {
    if (document.getElementById('jkn-vc-styles')) return;
    var style = document.createElement('style');
    style.id = 'jkn-vc-styles';
    style.textContent = [
      '#jkn-add-btn {',
      '  position: fixed; top: 120px; right: 20px; z-index: 2147483647;',
      '  display: flex; align-items: center; gap: 8px;',
      '  padding: 0 18px 0 14px; height: 44px;',
      '  background: rgba(255,255,255,0.92);',
      '  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);',
      '  border: 1px solid rgba(37,99,235,0.18);',
      '  border-radius: 22px;',
      '  color: #1e40af;',
      '  font-size: 13px; font-weight: 600; font-family: Poppins, -apple-system, BlinkMacSystemFont, sans-serif;',
      '  cursor: pointer;',
      '  box-shadow: 0 4px 16px rgba(37,99,235,0.18), 0 1px 3px rgba(0,0,0,0.06);',
      '  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);',
      '  letter-spacing: 0.2px;',
      '  white-space: nowrap;',
      '  line-height: 1;',
      '}',
      '#jkn-add-btn:hover {',
      '  background: rgba(255,255,255,0.98);',
      '  border-color: rgba(37,99,235,0.35);',
      '  box-shadow: 0 8px 28px rgba(37,99,235,0.25), 0 2px 6px rgba(0,0,0,0.08);',
      '  transform: translateY(-2px) scale(1.02);',
      '}',
      '#jkn-add-btn:active {',
      '  transform: translateY(0) scale(0.98);',
      '  box-shadow: 0 2px 8px rgba(37,99,235,0.15);',
      '}',
      '#jkn-add-btn svg { flex-shrink: 0; }',
      '#jkn-add-btn .jkn-btn-label { line-height: 1; }',
      '#jkn-add-btn .jkn-badge {',
      '  display: inline-flex; align-items: center; justify-content: center;',
      '  min-width: 18px; height: 18px; padding: 0 5px;',
      '  background: #2563eb; color: #fff;',
      '  border-radius: 9px;',
      '  font-size: 10px; font-weight: 700;',
      '  line-height: 1;',
      '}',
      '#jkn-toast {',
      '  position: fixed; bottom: 24px; right: 24px; z-index: 2147483647;',
      '  padding: 12px 20px;',
      '  background: #16a34a; color: #fff;',
      '  border-radius: 12px;',
      '  font-size: 13px; font-weight: 600;',
      '  font-family: Poppins, -apple-system, BlinkMacSystemFont, sans-serif;',
      '  box-shadow: 0 8px 32px rgba(0,0,0,0.18);',
      '  display: flex; align-items: center; gap: 8px;',
      '  animation: jkn-slide-in 0.3s ease;',
      '  line-height: 1;',
      '}',
      '@keyframes jkn-slide-in {',
      '  from { opacity: 0; transform: translateX(20px); }',
      '  to { opacity: 1; transform: translateX(0); }',
      '}',
      '@keyframes jkn-fade-out {',
      '  from { opacity: 1; transform: translateX(0); }',
      '  to { opacity: 0; transform: translateX(20px); }',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function showToast(message, isError) {
    var existing = document.getElementById('jkn-toast');
    if (existing) existing.remove();

    var toast = document.createElement('div');
    toast.id = 'jkn-toast';
    toast.innerHTML = [
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><polyline points="20 6 9 17 4 12"/></svg>',
      '<span>' + message + '</span>'
    ].join('');
    if (isError) {
      toast.style.background = '#dc2626';
    }
    document.body.appendChild(toast);

    setTimeout(function () {
      toast.style.animation = 'jkn-fade-out 0.25s ease forwards';
      setTimeout(function () { toast.remove(); }, 250);
    }, 2000);
  }

  async function updateBadgeCount() {
    var badge = document.getElementById('jkn-count-badge');
    if (!badge) return;
    var result = await chrome.storage.local.get(STORAGE_KEY);
    var data = result[STORAGE_KEY] || {};
    var count = Object.keys(data).length;
    badge.textContent = count;
  }

  function injectButton() {
    if (!isProductPage()) return;
    if (document.getElementById('jkn-add-btn')) return;

    injectStyles();

    var btn = document.createElement('button');
    btn.id = 'jkn-add-btn';
    btn.innerHTML = [
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
      '<span class="jkn-btn-label">Add to Collector</span>',
      '<span class="jkn-badge" id="jkn-count-badge">0</span>'
    ].join('');
    btn.addEventListener('click', async function () {
      await addProduct();
      updateBadgeCount();
    });
    document.body.appendChild(btn);

    updateBadgeCount();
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
      'font-family:Poppins,-apple-system,BlinkMacSystemFont,sans-serif',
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

})();
