// Service worker Shopee Kit: request room sync ke gateway KV supaya bebas CORS
// dari halaman Shopee Seller.

const ROOM_TIMEOUT_MS = 12000;

function normalizeBaseUrl(value) {
  const raw = String(value || "").trim().replace(/\/+$/, "");
  if (!raw) return { ok: false, error: "URL worker room sync belum diisi." };
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return { ok: false, error: "URL worker harus diawali http:// atau https://." };
    }
  } catch (_) {
    return { ok: false, error: "URL worker tidak valid." };
  }
  return { ok: true, value: raw };
}

function normalizeRoomCode(value) {
  const code = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z0-9]{8}$/.test(code)) {
    return { ok: false, error: "Kode room harus 8 karakter huruf/angka." };
  }
  return { ok: true, value: code };
}

async function fetchJson(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ROOM_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      ...options,
      cache: "no-store",
      signal: controller.signal
    });

    const raw = await response.text();
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch (_) {
      data = null;
    }

    if (!response.ok) {
      const detail =
        (data && (data.error || data.message)) ||
        (raw ? raw.slice(0, 200) : "HTTP " + response.status);
      return {
        ok: false,
        status: response.status,
        error: detail
      };
    }

    if (!data || typeof data !== "object") {
      return { ok: false, status: response.status, error: "Respon worker tidak valid." };
    }

    return { ok: true, status: response.status, data };
  } catch (error) {
    const message =
      error && error.name === "AbortError"
        ? "Permintaan ke worker habis waktu."
        : error instanceof Error
        ? error.message
        : String(error);
    return { ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

async function handleRoomRequest(message) {
  const base = normalizeBaseUrl(message.baseUrl);
  if (!base.ok) return base;

  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };

  if (message.action === "ROOM_CREATE") {
    const result = await fetchJson(base.value + "/api/rooms", {
      method: "POST",
      headers,
      body: JSON.stringify({ payload: message.payload })
    });
    if (!result.ok) return result;
    return {
      ok: true,
      status: result.status,
      room: result.data.room
    };
  }

  const code = normalizeRoomCode(message.code);
  if (!code.ok) return code;

  if (message.action === "ROOM_SAVE") {
    const result = await fetchJson(
      base.value + "/api/rooms/" + encodeURIComponent(code.value),
      {
        method: "PUT",
        headers,
        body: JSON.stringify({ payload: message.payload })
      }
    );
    if (!result.ok) return result;
    return {
      ok: true,
      status: result.status,
      room: result.data.room
    };
  }

  if (message.action === "ROOM_GET") {
    // Cloudflare KV eventual consistency: kadang room baru belum terbaca
    // tepat setelah dibuat dari lokasi lain. Coba sekali lagi kalau 404.
    let result = await fetchJson(
      base.value + "/api/rooms/" + encodeURIComponent(code.value),
      { method: "GET", headers }
    );
    if (!result.ok && result.status === 404) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      result = await fetchJson(
        base.value + "/api/rooms/" + encodeURIComponent(code.value),
        { method: "GET", headers }
      );
    }
    if (!result.ok) return result;
    return {
      ok: true,
      status: result.status,
      room: result.data.room
    };
  }

  if (message.action === "ROOM_DELETE") {
    const result = await fetchJson(
      base.value + "/api/rooms/" + encodeURIComponent(code.value),
      { method: "DELETE", headers }
    );
    return { ok: result.ok, status: result.status, error: result.error };
  }

  return { ok: false, error: "Action room tidak dikenal." };
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || typeof message !== "object") return false;

  const roomActions = ["ROOM_CREATE", "ROOM_SAVE", "ROOM_GET", "ROOM_DELETE"];
  if (!roomActions.includes(message.action)) return false;

  handleRoomRequest(message)
    .then(function (result) {
      sendResponse(result);
    })
    .catch(function (error) {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      });
    });

  return true;
});
