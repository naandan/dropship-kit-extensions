const DEFAULT_PRICE_RULES = [
  { minPrice: 0, maxPrice: 9999, operation: "MULTIPLY", value: 3 },
  { minPrice: 10000, maxPrice: 500000, operation: "MULTIPLY", value: 2 },
  { minPrice: 500001, maxPrice: null, operation: "ADD", value: 500000 },
];

function normalizePriceRules(value) {
  if (!Array.isArray(value)) return DEFAULT_PRICE_RULES;

  const rules = value
    .map(function (rule) {
      if (!rule || typeof rule !== "object") return null;

      const minPrice = Number(rule.minPrice);
      const maxPrice =
        rule.maxPrice === null || rule.maxPrice === ""
          ? null
          : Number(rule.maxPrice);
      const operation = rule.operation;
      const ruleValue = Number(rule.value);

      if (!Number.isFinite(minPrice) || minPrice < 0) return null;
      if (
        maxPrice !== null &&
        (!Number.isFinite(maxPrice) || maxPrice < minPrice)
      )
        return null;
      if (operation !== "MULTIPLY" && operation !== "ADD") return null;
      if (!Number.isFinite(ruleValue) || ruleValue < 0) return null;

      return {
        minPrice: Math.floor(minPrice),
        maxPrice: maxPrice === null ? null : Math.floor(maxPrice),
        operation: operation,
        value: ruleValue,
      };
    })
    .filter(function (rule) {
      return rule !== null;
    })
    .sort(function (a, b) {
      return a.minPrice - b.minPrice;
    });

  return rules.length > 0 ? rules : DEFAULT_PRICE_RULES;
}

function applyPriceRule(finalPrice, rule) {
  if (rule.operation === "MULTIPLY") {
    return finalPrice * rule.value;
  }
  return finalPrice + rule.value;
}

function roundPrice(price) {
  if (price <= 14000) {
    return 14999;
  }
  return Math.ceil(price / 5000) * 5000 - 1;
}

function calculateSellPrice(finalPrice, priceRules) {
  if (finalPrice <= 0) return 0;

  const rules = normalizePriceRules(priceRules);
  const matchedRule = rules.find(function (rule) {
    return (
      finalPrice >= rule.minPrice &&
      (rule.maxPrice === null || finalPrice <= rule.maxPrice)
    );
  });
  const rawSellPrice = matchedRule
    ? applyPriceRule(finalPrice, matchedRule)
    : finalPrice;

  return roundPrice(rawSellPrice);
}

function extractJakmallJson(html) {
  var startMarker = "var result = ";
  var startIndex = html.indexOf(startMarker);

  if (startIndex === -1) return null;

  var jsonStart = startIndex + startMarker.length;
  var braceCount = 0;
  var endIndex = -1;

  for (var i = jsonStart; i < html.length; i++) {
    if (html[i] === "{") braceCount++;
    if (html[i] === "}") {
      braceCount--;
      if (braceCount === 0) {
        endIndex = i + 1;
        break;
      }
    }
  }

  if (endIndex === -1) return null;

  var jsonStr = html.substring(jsonStart, endIndex);

  if (!jsonStr || jsonStr.trim().length === 0) return null;

  try {
    return JSON.parse(jsonStr);
  } catch (e) {
    return null;
  }
}

function parseJakmallHtmlResponse(html, requestedSkus, priceRules) {
  var data = extractJakmallJson(html);
  var rules = normalizePriceRules(priceRules);

  if (!data) {
    return requestedSkus.map(function (sku) {
      return {
        sku: sku,
        finalPrice: 0,
        sellPrice: 0,
        status: "ERROR",
      };
    });
  }

  var priceMap = {};
  var duplicates = {};

  for (var p = 0; p < data.products.length; p++) {
    var product = data.products[p];
    var city = (product.warehouse && product.warehouse.display_city || "")
      .toLowerCase();
    if (city.indexOf("jakarta barat") === -1) continue;

    for (var s = 0; s < product.sku.length; s++) {
      var skuData = product.sku[s];
      var upperSku = skuData.sku.toUpperCase();
      if (priceMap[upperSku] !== undefined) {
        duplicates[upperSku] = true;
        continue;
      }
      priceMap[upperSku] = skuData.final_price;
    }
  }

  return requestedSkus.map(function (sku) {
    var upperSku = sku.toUpperCase();
    var finalPrice = priceMap[upperSku];

    if (finalPrice === undefined) {
      return {
        sku: sku,
        finalPrice: 0,
        sellPrice: 0,
        status: "NOT_FOUND",
      };
    }

    if (duplicates[upperSku]) {
      return {
        sku: sku,
        finalPrice: finalPrice,
        sellPrice: calculateSellPrice(finalPrice, rules),
        status: "DUPLICATE_SKIPPED",
      };
    }

    return {
      sku: sku,
      finalPrice: finalPrice,
      sellPrice: calculateSellPrice(finalPrice, rules),
      status: "FOUND",
    };
  });
}

async function fetchPrices(skus, config) {
  if (skus.length === 0) return [];

  var timeout = (config && config.jmRequestTimeout) || 10000;
  var batchSize = (config && config.jmBatchSize) || 5;
  var priceRules = normalizePriceRules(
    config ? config.jmPriceRules : null
  );

  var results = [];

  for (var i = 0; i < skus.length; i += batchSize) {
    var batch = skus.slice(i, i + batchSize);
    var url =
      "https://www.jakmall.com/search?q=" +
      batch
        .map(function (s) {
          return encodeURIComponent(s);
        })
        .join("+");

    try {
      var controller = new AbortController();
      var timer = setTimeout(function () {
        controller.abort();
      }, timeout);

      var response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);

      if (!response.ok) {
        for (var j = 0; j < batch.length; j++) {
          results.push({
            sku: batch[j],
            finalPrice: 0,
            sellPrice: 0,
            status: "ERROR",
          });
        }
        continue;
      }

      var html = await response.text();
      var batchResults = parseJakmallHtmlResponse(html, batch, priceRules);
      for (var j = 0; j < batchResults.length; j++) {
        results.push(batchResults[j]);
      }
    } catch (e) {
      for (var j = 0; j < batch.length; j++) {
        results.push({
          sku: batch[j],
          finalPrice: 0,
          sellPrice: 0,
          status: "ERROR",
        });
      }
    }
  }

  return results;
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (message.action === "fetchPrices") {
    chrome.storage.local.get(null).then(function (config) {
      fetchPrices(message.skus, config).then(function (results) {
        sendResponse({ results: results });
      });
    });
    return true;
  }
});
