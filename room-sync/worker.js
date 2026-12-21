// Room sync gateway untuk Dropship Kit.
// Tanpa auth: kode room adalah kunci akses. Room otomatis kedaluwarsa saat idle
// (TTL diperpanjang setiap GET/PUT) supaya data tidak menumpuk di KV.

const ROOM_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const ROOM_CODE_LENGTH = 8;
const ROOM_KEY_PREFIX = "room:";
const MAX_PAYLOAD_BYTES = 64 * 1024;
const DEFAULT_TTL_SECONDS = 3 * 24 * 60 * 60;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
      ...extraHeaders
    }
  });
}

function getTtlSeconds(env) {
  const parsed = Number.parseInt(env?.ROOM_TTL_SECONDS || "", 10);
  if (Number.isFinite(parsed) && parsed >= 60) return parsed;
  return DEFAULT_TTL_SECONDS;
}

function normalizeCode(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function isValidCode(code) {
  if (code.length !== ROOM_CODE_LENGTH) return false;
  for (const char of code) {
    if (!ROOM_CODE_ALPHABET.includes(char)) return false;
  }
  return true;
}

function randomCode() {
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

function roomKey(code) {
  return ROOM_KEY_PREFIX + code;
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function validatePayload(payload) {
  if (!isPlainObject(payload)) {
    return { ok: false, status: 400, error: "payload harus berupa object." };
  }

  if (payload.data !== undefined && payload.data !== null && !isPlainObject(payload.data)) {
    return { ok: false, status: 400, error: "payload.data harus berupa object." };
  }

  if (payload.list !== undefined && payload.list !== null && !isPlainObject(payload.list)) {
    return { ok: false, status: 400, error: "payload.list harus berupa object." };
  }

  const dataOk = isPlainObject(payload.data) && Object.keys(payload.data).length > 0;
  const listOk = isPlainObject(payload.list) && (
    (Array.isArray(payload.list.options) && payload.list.options.length > 0) ||
    (Array.isArray(payload.list.groups) &&
      payload.list.groups.some((group) => Array.isArray(group?.options) && group.options.length > 0))
  );

  if (!dataOk && !listOk) {
    return {
      ok: false,
      status: 400,
      error: "Room harus berisi data variasi atau list variasi."
    };
  }

  const size = new TextEncoder().encode(JSON.stringify(payload)).length;
  if (size > MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      error: `Payload terlalu besar (${size} byte, maksimal ${MAX_PAYLOAD_BYTES} byte).`
    };
  }

  return { ok: true };
}

async function readJsonBody(request) {
  const raw = await request.text();
  if (!raw) return { ok: false, status: 400, error: "Body kosong." };
  if (new TextEncoder().encode(raw).length > MAX_PAYLOAD_BYTES + 4096) {
    return { ok: false, status: 413, error: "Body terlalu besar." };
  }

  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch (_) {
    return { ok: false, status: 400, error: "Body bukan JSON valid." };
  }
}

function publicRoom(code, room) {
  return {
    code,
    payload: room.payload,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    lastUsedAt: room.lastUsedAt,
    expiresAt: room.expiresAt,
    ttlSeconds: room.ttlSeconds
  };
}

async function createRoom(request, env, ttlSeconds) {
  const body = await readJsonBody(request);
  if (!body.ok) return json({ ok: false, error: body.error }, body.status);

  const payload = body.value?.payload;
  const valid = validatePayload(payload);
  if (!valid.ok) return json({ ok: false, error: valid.error }, valid.status);

  const now = Date.now();
  const room = {
    v: 1,
    payload,
    createdAt: now,
    updatedAt: now,
    lastUsedAt: now,
    expiresAt: now + ttlSeconds * 1000,
    ttlSeconds
  };

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    const existing = await env.ROOMS.get(roomKey(code));
    if (existing) continue;

    await env.ROOMS.put(roomKey(code), JSON.stringify(room), {
      expirationTtl: ttlSeconds
    });
    return json({ ok: true, room: publicRoom(code, room) }, 201);
  }

  return json({ ok: false, error: "Gagal membuat kode room unik." }, 500);
}

async function updateRoom(request, env, code, ttlSeconds) {
  if (!isValidCode(code)) {
    return json({ ok: false, error: "Kode room tidak valid." }, 400);
  }

  const body = await readJsonBody(request);
  if (!body.ok) return json({ ok: false, error: body.error }, body.status);

  const payload = body.value?.payload;
  const valid = validatePayload(payload);
  if (!valid.ok) return json({ ok: false, error: valid.error }, valid.status);

  const raw = await env.ROOMS.get(roomKey(code));
  if (!raw) return json({ ok: false, error: "Room tidak ditemukan atau sudah kedaluwarsa." }, 404);

  let room;
  try {
    room = JSON.parse(raw);
  } catch (_) {
    return json({ ok: false, error: "Data room rusak." }, 500);
  }

  const now = Date.now();
  room.payload = payload;
  room.updatedAt = now;
  room.lastUsedAt = now;
  room.expiresAt = now + ttlSeconds * 1000;
  room.ttlSeconds = ttlSeconds;

  await env.ROOMS.put(roomKey(code), JSON.stringify(room), {
    expirationTtl: ttlSeconds
  });

  return json({ ok: true, room: publicRoom(code, room) });
}

async function getRoom(env, code, ttlSeconds) {
  if (!isValidCode(code)) {
    return json({ ok: false, error: "Kode room tidak valid." }, 400);
  }

  const raw = await env.ROOMS.get(roomKey(code));
  if (!raw) return json({ ok: false, error: "Room tidak ditemukan atau sudah kedaluwarsa." }, 404);

  let room;
  try {
    room = JSON.parse(raw);
  } catch (_) {
    return json({ ok: false, error: "Data room rusak." }, 500);
  }

  const now = Date.now();
  if (room.expiresAt && room.expiresAt <= now) {
    await env.ROOMS.delete(roomKey(code));
    return json({ ok: false, error: "Room tidak ditemukan atau sudah kedaluwarsa." }, 404);
  }

  // Perpanjang TTL setiap room dipakai (sliding expiry idle).
  room.lastUsedAt = now;
  room.expiresAt = now + ttlSeconds * 1000;
  room.ttlSeconds = ttlSeconds;
  await env.ROOMS.put(roomKey(code), JSON.stringify(room), {
    expirationTtl: ttlSeconds
  });

  return json({ ok: true, room: publicRoom(code, room) });
}

async function deleteRoom(env, code) {
  if (!isValidCode(code)) {
    return json({ ok: false, error: "Kode room tidak valid." }, 400);
  }

  await env.ROOMS.delete(roomKey(code));
  return json({ ok: true });
}

export async function handleRequest(request, env) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (!env?.ROOMS) {
    return json(
      { ok: false, error: "KV namespace ROOMS belum di-bind ke Worker." },
      500
    );
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const ttlSeconds = getTtlSeconds(env);

  try {
    if (path === "/" && request.method === "GET") {
      return json({
        ok: true,
        service: "dropship-room-sync",
        ttlSeconds
      });
    }

    if (path === "/api/rooms" && request.method === "POST") {
      return await createRoom(request, env, ttlSeconds);
    }

    const match = path.match(/^\/api\/rooms\/([^/]+)$/);
    if (match) {
      const code = normalizeCode(decodeURIComponent(match[1]));

      if (request.method === "GET") return await getRoom(env, code, ttlSeconds);
      if (request.method === "PUT") return await updateRoom(request, env, code, ttlSeconds);
      if (request.method === "DELETE") return await deleteRoom(env, code);
    }

    return json({ ok: false, error: "Endpoint tidak ditemukan." }, 404);
  } catch (error) {
    return json(
      {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      },
      500
    );
  }
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env);
  }
};
