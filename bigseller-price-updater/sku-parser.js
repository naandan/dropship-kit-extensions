function stripOuterParens(str) {
  str = str.trim();
  while (str.length >= 2 && str.charAt(0) === '(' && str.charAt(str.length - 1) === ')') {
    str = str.substring(1, str.length - 1).trim();
  }
  return str;
}

function parseSkuPattern(sku) {
  if (!sku || typeof sku !== 'string') return null;
  var trimmed = sku.trim();
  if (!trimmed) return null;

  var hasPlus = trimmed.indexOf('+') !== -1;
  var hasSlash = trimmed.indexOf('/') !== -1;

  if (!hasPlus && !hasSlash && !/^\d+-/.test(trimmed)) {
    return null;
  }

  var segments = trimmed.split('+');
  var components = [];
  var allSkus = [];

  for (var i = 0; i < segments.length; i++) {
    var seg = segments[i].trim();
    if (!seg) continue;

    seg = stripOuterParens(seg);

    var alts = seg.split('/');
    var alternatives = [];

    for (var j = 0; j < alts.length; j++) {
      var altPart = alts[j].trim();
      altPart = stripOuterParens(altPart);

      var altMatch = altPart.match(/^(\d+)-(.+)$/);
      var altSku = altMatch ? altMatch[2].trim() : altPart;
      var altQty = altMatch ? parseInt(altMatch[1], 10) : 1;

      if (altSku) {
        alternatives.push({ sku: altSku, qty: altQty });
        var upper = altSku.toUpperCase();
        if (allSkus.indexOf(upper) === -1) allSkus.push(upper);
      }
    }

    if (alternatives.length > 0) {
      var first = alternatives[0];
      components.push({
        qty: first.qty,
        sku: first.sku,
        alternatives: alternatives
      });
    }
  }

  if (components.length === 0) return null;

  return {
    components: components,
    allIndividualSkus: allSkus
  };
}

function extractAllSkus(parsedItems) {
  var all = [];
  for (var i = 0; i < parsedItems.length; i++) {
    var item = parsedItems[i];
    if (item && item.allIndividualSkus) {
      for (var j = 0; j < item.allIndividualSkus.length; j++) {
        var sku = item.allIndividualSkus[j];
        if (all.indexOf(sku) === -1) all.push(sku);
      }
    }
  }
  return all;
}

function combinePrice(components, priceMap) {
  var total = 0;
  for (var i = 0; i < components.length; i++) {
    var comp = components[i];
    var bestPrice = 0;

    for (var j = 0; j < comp.alternatives.length; j++) {
      var alt = comp.alternatives[j];
      var upper = alt.sku.toUpperCase();
      var price = priceMap[upper];
      if (price !== undefined && price > 0) {
        var altTotal = price * alt.qty;
        if (altTotal > bestPrice) {
          bestPrice = altTotal;
        }
      }
    }

    total += bestPrice;
  }
  return total;
}
