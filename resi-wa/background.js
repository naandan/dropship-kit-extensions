/**
 * Background service worker: mengambil stok dari GraphQL JakartaNotebook.
 *
 * Request dilakukan di sini (bukan di content script) supaya terbebas dari
 * CORS halaman Shopee/BigSeller. Izin host ada di manifest.
 */
importScripts("shared/jaknot-stock.js", "stock.js");

const GRAPHQL_URL = "https://graphql.jakartanotebook.com/graphql/v3";
const BATCH_SIZE = 10;
const REQUEST_TIMEOUT_MS = 15000;
const MAX_RETRY = 2;
const SEND_TIMEOUT_MS = 30000;

const S = self.RWStock;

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
    isAvailable: entry.isAvailable === true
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
      checkedAt: Date.now()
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
    branches: S.dedupeBranches(branches, 1),
    checkedAt: Date.now()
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
    query: buildQuery(batch.length)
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
          Accept: "application/json"
        },
        body: buildRequestBody(batch),
        signal: controller.signal,
        cache: "no-store"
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

async function handleFetchStock(message) {
  const skus = S.uniqueSkus(message.skus || []);

  if (!skus.length) {
    return { ok: true, results: {}, errors: {}, fetchedCount: 0 };
  }

  const results = {};
  const errors = {};
  let endpointBroken = null;

  for (let index = 0; index < skus.length; index += BATCH_SIZE) {
    if (endpointBroken) break;

    const batch = skus.slice(index, index + BATCH_SIZE);

    try {
      const data = await requestBatch(batch);
      const parsed = parseBatchResponse(data, batch);

      for (const sku of batch) {
        if (parsed[sku]) results[sku] = parsed[sku];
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
    for (const sku of skus) {
      if (!errors[sku] && !results[sku]) errors[sku] = endpointBroken;
    }
  }

  return {
    ok: true,
    results: results,
    errors: errors,
    fetchedCount: skus.length
  };
}

async function handleSendWhatsApp(message) {
  const baseUrl = String(message.baseUrl || "")
    .trim()
    .replace(/\/+$/, "");
  const apiKey = String(message.apiKey || "").trim();
  const clientId = String(message.clientId || "").trim();
  const to = String(message.to || "").trim();
  const text = String(message.message == null ? "" : message.message);
  const mediaUrl = String(message.mediaUrl || "").trim();

  if (!baseUrl) return { ok: false, error: "Base URL gateway belum diatur." };
  if (!apiKey) return { ok: false, error: "API key belum diatur." };
  if (!clientId) return { ok: false, error: "Client ID belum diatur." };
  if (!to) return { ok: false, error: "Nomor WA cabang belum diatur." };
  if (!text.trim()) return { ok: false, error: "Pesan kosong." };

  const body = {
    client_id: clientId,
    to: to,
    message: text
  };

  if (mediaUrl) body.media_url = mediaUrl;

  const controller = new AbortController();
  const timer = setTimeout(function () {
    controller.abort();
  }, SEND_TIMEOUT_MS);

  try {
    const response = await fetch(baseUrl + "/api/v1/message/send/media/", {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    const rawText = await response.text();
    let parsed = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch (_) {
      parsed = null;
    }

    if (!response.ok) {
      const detail =
        (parsed && (parsed.message || parsed.error)) ||
        (rawText ? rawText.slice(0, 300) : "HTTP " + response.status);

      return {
        ok: false,
        status: response.status,
        error: "Gateway HTTP " + response.status + ": " + detail,
        body: parsed || rawText
      };
    }

    return {
      ok: true,
      status: response.status,
      body: parsed || rawText
    };
  } catch (error) {
    const text =
      error && error.name === "AbortError"
        ? "Permintaan ke gateway habis waktu."
        : error instanceof Error
        ? error.message
        : String(error);

    return { ok: false, error: text };
  } finally {
    clearTimeout(timer);
  }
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
          errors: {}
        });
      });

    return true;
  }

  if (message.action === "sendWhatsApp") {
    handleSendWhatsApp(message)
      .then(function (result) {
        sendResponse(result);
      })
      .catch(function (error) {
        sendResponse({
          ok: false,
          error:
            error instanceof Error ? error.message : "Gagal mengirim pesan."
        });
      });

    return true;
  }

  return false;
});
