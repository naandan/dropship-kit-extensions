import assert from "node:assert/strict";
import { handleRequest } from "./worker.js";

class MockKV {
  constructor() {
    this.store = new Map();
    this.ttls = new Map();
  }

  async get(key) {
    return this.store.has(key) ? this.store.get(key) : null;
  }

  async put(key, value, options = {}) {
    this.store.set(key, value);
    if (options.expirationTtl) this.ttls.set(key, options.expirationTtl);
  }

  async delete(key) {
    this.store.delete(key);
    this.ttls.delete(key);
  }
}

const env = { ROOMS: new MockKV(), ROOM_TTL_SECONDS: "3600" };
const base = "https://room.test";

async function request(method, path, body) {
  const init = {
    method,
    headers: body ? { "Content-Type": "application/json" } : {}
  };
  if (body !== undefined) init.body = JSON.stringify(body);

  const response = await handleRequest(new Request(base + path, init), env);
  const data = await response.json();
  return { response, data };
}

const payload = {
  data: {
    merah: { variant: "Merah", sku: "SKU-1", price: "1000", stock: "5" }
  },
  list: {
    version: 1,
    groups: [{ name: "Warna", options: ["Merah", "Biru"] }]
  }
};

// Health check
{
  const { response, data } = await request("GET", "/");
  assert.equal(response.status, 200);
  assert.equal(data.service, "dropship-room-sync");
}

// Create
let code;
{
  const { response, data } = await request("POST", "/api/rooms", { payload });
  assert.equal(response.status, 201);
  assert.equal(data.ok, true);
  assert.match(data.room.code, /^[A-Z0-9]{8}$/);
  code = data.room.code;
  assert.equal(env.ROOMS.ttls.get("room:" + code), 3600);
}

// Get + sliding refresh
{
  env.ROOMS.ttls.set("room:" + code, 1);
  const { response, data } = await request("GET", "/api/rooms/" + code.toLowerCase());
  assert.equal(response.status, 200);
  assert.equal(data.room.payload.list.groups[0].name, "Warna");
  assert.equal(env.ROOMS.ttls.get("room:" + code), 3600);
}

// Update
{
  const nextPayload = { list: { version: 1, groups: [{ name: "Ukuran", options: ["S", "M"] }] } };
  const { response, data } = await request("PUT", "/api/rooms/" + code, { payload: nextPayload });
  assert.equal(response.status, 200);
  assert.equal(data.room.payload.list.groups[0].name, "Ukuran");
  assert.equal(data.room.payload.data, undefined);
}

// Invalid room
{
  const { response } = await request("GET", "/api/rooms/AAAAAAAA");
  assert.equal(response.status, 404);
  const { response: invalid } = await request("GET", "/api/rooms/123");
  assert.equal(invalid.status, 400);
}

// Empty payload rejected
{
  const { response } = await request("POST", "/api/rooms", { payload: {} });
  assert.equal(response.status, 400);
  const { response: tooBig } = await request("POST", "/api/rooms", {
    payload: { data: { big: "x".repeat(70 * 1024) } }
  });
  assert.equal(tooBig.status, 413);
}

// List format versi baru (options flat) juga diterima
{
  const { response, data } = await request("POST", "/api/rooms", {
    payload: { list: { version: 2, groupName: "Warna", options: ["Merah", "Biru"] } }
  });
  assert.equal(response.status, 201);
  assert.equal(data.room.payload.list.options.length, 2);
  await request("DELETE", "/api/rooms/" + data.room.code);
}

// Delete
{
  const { response, data } = await request("DELETE", "/api/rooms/" + code);
  assert.equal(response.status, 200);
  assert.equal(data.ok, true);
  const { response: after } = await request("GET", "/api/rooms/" + code);
  assert.equal(after.status, 404);
}

console.log("room-sync worker tests passed");
