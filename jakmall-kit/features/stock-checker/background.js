/**
 * Background service worker: mengambil stok dari GraphQL JakartaNotebook dan
 * menyimpannya di chrome.storage.local.
 *
 * Request dilakukan di sini (bukan di content script) supaya terbebas dari
 * CORS halaman Jakmall. Izin host ada di manifest.
 */
importScripts("/shared/jaknot-stock.js", "stock.js");

const GRAPHQL_URL = "https://graphql.jakartanotebook.com/graphql/v3";
const BATCH_SIZE = 10;
const REQUEST_TIMEOUT_MS = 15000;
const MAX_RETRY = 2;

const S = self.JKMStock;

function delay(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function buildQuery(count) {
  const variableDefs = [];
  const selections = [];

  for (let i = 0; i < count; i++) {
    variableDefs.push("$keyword" + i + ": String!");
    selections.push(
      "sku" +
        i +
        ": getProductList(keyword: $keyword" +
        i +
        ", limit: 20) { edges { id isActive group { code } stockAvailabilities { name type text isAvailable } } }"
    );
  }

  return (
    "query JakmallStockCheck(" +
    variableDefs.join(", ") +
    ") { " +
    selections.join(" ") +
    " }"
  );
}

function toBranch(entry) {
  if (!entry || typeof entry !== "object") return null;
  if (typeof entry.name !== "string" || typeof entry.type !== "string") {
    return null;
  }

  return {
    name: entry.name,
    type: entry.type,
    text: typeof entry.text === "string" ? entry.text : "",
    isAvailable: entry.isAvailable === true,
  };
}

function pickEdges(edges, sku) {
  const target = S.normalizeSku(sku);

  const byId = edges.filter(function (edge) {
    return edge && typeof edge.id === "string" && S.normalizeSku(edge.id) === target;
  });

  if (byId.length) return byId;

  return edges.filter(function (edge) {
    return (
      edge &&
      edge.group &&
      typeof edge.group.code === "string" &&
      S.normalizeSku(edge.group.code) === target
    );
  });
}

function toRawResult(sku, edges) {
  const normalized = S.normalizeSku(sku);
  const chosen = pickEdges(Array.isArray(edges) ? edges : [], normalized);

  if (!chosen.length) {
    return {
      sku: normalized,
      matched: false,
      isActive: false,
      branches: [],
      checkedAt: Date.now(),
    };
  }

  const active = chosen.filter(function (edge) {
    return edge && edge.isActive !== false;
  });

  const branches = [];
  for (const edge of active) {
    const list = Array.isArray(edge.stockAvailabilities)
      ? edge.stockAvailabilities
      : [];

    for (const entry of list) {
      const branch = toBranch(entry);
      if (branch) branches.push(branch);
    }
  }

  return {
    sku: normalized,
    matched: true,
    isActive: active.length > 0,
    branches: S.dedupeBranches(branches, -1),
    checkedAt: Date.now(),
  };
}

function buildRequestBody(batch) {
  const variables = {};

  batch.forEach(function (sku, index) {
    variables["keyword" + index] = sku;
  });

  return JSON.stringify({
    operationName: "JakmallStockCheck",
    variables: variables,
    query: buildQuery(batch.length),
  });
}

function readErrorMessages(data) {
  if (!data || !Array.isArray(data.errors)) return "";
  return data.errors
    .map(function (error) {
      return error && typeof error.message === "string" ? error.message : "";
    })
    .filter(Boolean)
    .join("; ");
}

async function requestBatch(batch) {
  let lastError = null;

  for (let attempt = 0; attempt <= MAX_RETRY; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(function () {
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(GRAPHQL_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: buildRequestBody(batch),
        signal: controller.signal,
        cache: "no-store",
      });

      if (response.status === 404) {
        const error = new Error(
          "Endpoint JakartaNotebook tidak ditemukan (HTTP 404). Endpoint atau konfigurasi mungkin berubah."
        );
        error.code = "ENDPOINT_404";
        throw error;
      }

      if (!response.ok) {
        lastError = new Error("JakartaNotebook HTTP " + response.status);
      } else {
        let data;
        try {
          data = await response.json();
        } catch (_) {
          lastError = new Error("Respons JakartaNotebook bukan JSON yang valid.");
          data = null;
        }

        if (data) {
          const graphQlError = readErrorMessages(data);
          if (graphQlError) {
            lastError = new Error(graphQlError);
          } else {
            return data;
          }
        }
      }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (lastError.code === "ENDPOINT_404") throw lastError;
    } finally {
      clearTimeout(timer);
    }

    if (attempt < MAX_RETRY) {
      await delay(700 * (attempt + 1));
    }
  }

  throw lastError || new Error("Gagal mengambil stok dari JakartaNotebook.");
}

function parseBatchResponse(data, batch) {
  const result = {};

  batch.forEach(function (sku, index) {
    const alias = "sku" + index;
    const productList =
      data && data.data && data.data[alias] ? data.data[alias] : null;
    const edges =
      productList && Array.isArray(productList.edges) ? productList.edges : [];

    result[sku] = toRawResult(sku, edges);
  });

  return result;
}

async function readCache() {
  const data = await chrome.storage.local.get(S.CACHE_KEY);
  const cache = data ? data[S.CACHE_KEY] : null;
  return cache && typeof cache === "object" && !Array.isArray(cache)
    ? cache
    : {};
}

async function writeCache(cache) {
  const now = Date.now();

  for (const key of Object.keys(cache)) {
    const entry = cache[key];
    if (!entry || !entry.checkedAt || now - entry.checkedAt > S.CACHE_MAX_AGE_MS) {
      delete cache[key];
    }
  }

  await chrome.storage.local.set({ [S.CACHE_KEY]: cache });
}

async function handleFetchStock(message) {
  const skus = S.uniqueSkus(message.skus || []);
  const force = message.force === true;
  const cache = await readCache();
  const now = Date.now();

  const results = {};
  const errors = {};
  const toFetch = [];

  for (const sku of skus) {
    const cached = cache[sku];
    if (!force && cached && cached.checkedAt && now - cached.checkedAt <= S.CACHE_TTL_MS) {
      results[sku] = cached;
    } else {
      toFetch.push(sku);
    }
  }

  let endpointBroken = null;

  for (let index = 0; index < toFetch.length; index += BATCH_SIZE) {
    if (endpointBroken) break;

    const batch = toFetch.slice(index, index + BATCH_SIZE);

    try {
      const data = await requestBatch(batch);
      const parsed = parseBatchResponse(data, batch);

      for (const sku of batch) {
        const raw = parsed[sku];
        if (!raw) continue;
        results[sku] = raw;
        cache[sku] = raw;
      }
    } catch (error) {
      const messageText =
        error instanceof Error
          ? error.message
          : "Gagal mengambil stok dari JakartaNotebook.";

      for (const sku of batch) {
        errors[sku] = messageText;
      }

      if (error && error.code === "ENDPOINT_404") {
        endpointBroken = messageText;
      }
    }
  }

  if (endpointBroken) {
    for (const sku of toFetch) {
      if (!errors[sku] && !results[sku]) errors[sku] = endpointBroken;
    }
  }

  try {
    await writeCache(cache);
  } catch (_) {
    // Cache gagal ditulis bukan alasan untuk menggagalkan pengecekan.
  }

  return {
    ok: true,
    results: results,
    errors: errors,
    fetchedCount: toFetch.length,
    cachedCount: skus.length - toFetch.length,
  };
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || typeof message !== "object") return false;

  if (message.action === "fetchStock") {
    handleFetchStock(message)
      .then(function (result) {
        sendResponse(result);
      })
      .catch(function (error) {
        sendResponse({
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Gagal mengambil stok dari JakartaNotebook.",
          results: {},
          errors: {},
        });
      });

    return true;
  }

  if (message.action === "clearStockCache") {
    chrome.storage.local
      .remove(S.CACHE_KEY)
      .then(function () {
        sendResponse({ ok: true });
      })
      .catch(function (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Gagal menghapus cache.",
        });
      });

    return true;
  }

  return false;
});
