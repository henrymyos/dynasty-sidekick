import { test } from "node:test";
import assert from "node:assert/strict";

// Redis + live feeds are faked through fetch; env must be set before import.
process.env.KV_REST_API_URL = "https://redis.test";
process.env.KV_REST_API_TOKEN = "t";
const { ensureFresh } = await import("../api/values-history.js");

function fakeFetch(index, livePlayers) {
  const writes = [];
  globalThis.fetch = async (url, opts = {}) => {
    const json = body => ({ ok: true, json: async () => body });
    if (url === "https://redis.test") {
      const cmd = JSON.parse(opts.body);
      if (cmd[0] === "GET" && cmd[1] === "dp:values:index") return json({ result: index && JSON.stringify(index) });
      writes.push(cmd);
      return json({ result: "OK" });
    }
    if (url.endsWith("/api/ktc-dynasty")) return json({ players: livePlayers, picks: {} });
    return json({ allPlayers: [] });
  };
  return writes;
}

test("a stale index is still served when the live KTC feed comes back empty", async () => {
  const writes = fakeFetch(["2026-11-20"], {});
  assert.deepEqual(await ensureFresh("localhost:3000"), ["2026-11-20"]);
  assert.equal(writes.length, 0, "no empty snapshot written");
});

test("with nothing stored, an empty live feed is still an error", async () => {
  fakeFetch(null, {});
  await assert.rejects(ensureFresh("localhost:3000"), /snapshot looks empty/);
});

test("a healthy live feed adds today's snapshot", async () => {
  const players = {};
  for (let i = 0; i < 120; i++) players["p" + i] = { value: 1000 + i };
  const writes = fakeFetch(["2026-11-20"], players);
  const index = await ensureFresh("localhost:3000");
  assert.equal(index.length, 2);
  assert.ok(writes.some(c => c[0] === "SET" && c[1].startsWith("dp:values:snap:")));
});
