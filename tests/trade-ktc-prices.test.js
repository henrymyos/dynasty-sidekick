import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Run ktcPricesFrom from index.html's inline script on its own.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("function ktcPricesFrom");
const end = html.indexOf("function currentKtcPrices");
assert.ok(start > 0 && end > start, "ktcPricesFrom not found in index.html");
const ctx = {};
vm.runInNewContext(html.slice(start, end) + ";this.f = ktcPricesFrom;", ctx);
const prices = (live, hist) => JSON.parse(JSON.stringify(ctx.f(live, hist)));

const hist = {
  dates: ["2026-11-23", "2026-11-30"],
  players: {
    "jamarr chase": { v: [9800, 9900], f: [1, 1] },
    "retired guy": { v: [1200, null], f: [null, null] },  // gone from the latest week
  },
  picks: { "2027|mid|1": [6000, 6100], "2027|late|2": [2500, null] },
};

test("live KTC values win when the live feed has players", () => {
  const live = { players: { "jamarr chase": { value: 9950 }, "no value": { value: 0 } }, picks: { "2027|mid|1": 6200 } };
  assert.deepEqual(prices(live, hist),
    { players: { "jamarr chase": 9950 }, picks: { "2027|mid|1": 6200 }, label: "current" });
});

test("an empty live feed falls back to the newest stored weekly snapshot", () => {
  assert.deepEqual(prices({ players: {}, picks: {} }, hist),
    { players: { "jamarr chase": 9900 }, picks: { "2027|mid|1": 6100 }, label: "as of 2026-11-30" });
  assert.deepEqual(prices(null, hist).label, "as of 2026-11-30");
});

test("no usable live or stored values gives null (caller shows n/a / the archive)", () => {
  assert.equal(ctx.f({ players: {} }, null), null);
  assert.equal(ctx.f(null, { dates: [], players: {}, picks: {} }), null);
  assert.equal(ctx.f(null, { dates: ["2026-11-30"], players: { x: { v: [null] } }, picks: {} }), null);
});

// Pick lookup used by trade valuation.
const pStart = html.indexOf("function avgPickValueFromMap");
const pEnd = html.indexOf("// KTC-style trade fairness");
assert.ok(pStart > 0 && pEnd > pStart, "pick lookup not found in index.html");
const pctx = {};
vm.runInNewContext(html.slice(pStart, pEnd) + ";this.f = pickValueWithFallback;", pctx);

test("pick values: own season, then earlier seasons, then later seasons", () => {
  const picks = { "2027|early|1": 7000, "2027|mid|1": 6000, "2027|late|1": 5000, "2028|mid|2": 2800 };
  assert.equal(pctx.f(picks, "2027", 1), 6000);         // tier average
  assert.equal(pctx.f(picks, "2029", 1), 6000);         // beyond horizon -> earlier year
  assert.equal(pctx.f(picks, "2026", 1), 6000);         // draft already held -> later year
  assert.equal(pctx.f(picks, "2026", 2), 2800);
  assert.equal(pctx.f(picks, "2026", 5), null);         // KTC lists no 5th-round picks
});
