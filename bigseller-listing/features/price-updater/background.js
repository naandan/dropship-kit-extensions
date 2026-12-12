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

function parseJaknotGraphqlResponse(data, requestedSkus, aliases, priceRules) {
  var rules = normalizePriceRules(priceRules);

  if (!data || !data.data) {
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

  for (var p = 0; p < requestedSkus.length; p++) {
    var upperSku = requestedSkus[p].toUpperCase();
    var productList = data.data[aliases[p]];
    var edges = productList && Array.isArray(productList.edges)
      ? productList.edges
      : [];

    for (var idIndex = 0; idIndex < edges.length; idIndex++) {
      var idEdge = edges[idIndex];
      var idBottom = idEdge.price && Number(idEdge.price.bottom);
      if (
        typeof idEdge.id === "string" &&
        idEdge.id.toUpperCase() === upperSku &&
        Number.isFinite(idBottom) &&
        idBottom > 0
      ) {
        priceMap[upperSku] = idBottom;
        break;
      }
    }

    if (priceMap[upperSku] !== undefined) continue;

    for (var e = 0; e < edges.length; e++) {
      var edge = edges[e];
      var code = edge.group && edge.group.code;
      var bottom = edge.price && Number(edge.price.bottom);
      if (typeof code !== "string" || code.toUpperCase() !== upperSku) continue;
      if (Number.isFinite(bottom) && bottom > 0) {
        priceMap[upperSku] = bottom;
        break;
      }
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
  var batchSize = Math.max(1, Math.floor((config && config.jmBatchSize) || 20));
  var priceRules = normalizePriceRules(
    config ? config.jmPriceRules : null
  );
  var graphqlUrl = "https://graphql.jakartanotebook.com/graphql/v3";
  var shoppingLocationId = "kmeGKL";

  var results = [];

  for (var i = 0; i < skus.length; i += batchSize) {
    var batch = skus.slice(i, i + batchSize);
    var aliases = batch.map(function (_, index) {
      return "sku" + index;
    });
    var variables = { locationId: shoppingLocationId };
    var variableDefinitions = ["$locationId: String!"];
    var selections = [];

    for (var b = 0; b < batch.length; b++) {
      var keywordVariable = "keyword" + b;
      variables[keywordVariable] = batch[b];
      variableDefinitions.push("$" + keywordVariable + ": String!");
      selections.push(
        aliases[b] +
          ': getProductList(keyword: $' +
          keywordVariable +
          ', limit: 60) { edges { id group { code } price(shoppingLocationId: $locationId) { bottom } } }'
      );
    }

    var query =
      "query FetchPrices(" +
      variableDefinitions.join(", ") +
      ") { " +
      selections.join(" ") +
      " }";

    try {
      var controller = new AbortController();
      var timer = setTimeout(function () {
        controller.abort();
      }, timeout);

      var response;
      try {
        response = await fetch(graphqlUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            operationName: "FetchPrices",
            variables: variables,
            query: query,
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      if (!response.ok) {
        throw new Error("GraphQL JakartaNotebook HTTP " + response.status);
      }

      var data = await response.json();
      if (Array.isArray(data.errors) && data.errors.length > 0) {
        throw new Error(
          data.errors[0].message || "Query GraphQL JakartaNotebook gagal"
        );
      }

      var batchResults = parseJaknotGraphqlResponse(
        data,
        batch,
        aliases,
        priceRules
      );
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
