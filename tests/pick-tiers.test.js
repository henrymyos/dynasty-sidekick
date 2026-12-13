import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Run the standings / pick-tier block of index.html's inline script on its own.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("const standingsByRecord");
const end = html.indexOf("// Current-season standings:");
assert.ok(start > 0 && end > start, "standings block not found in index.html");
const ctx = { IS_DEFAULT_LEAGUE: true };
vm.runInNewContext(html.slice(start, end) + ";this.f = { projectedFinish, pickTierFn, futurePickYears };", ctx);
const { projectedFinish, pickTierFn, futurePickYears } = ctx.f;

// Family Dynasty, Sleeper, Dec 12 2026 (after week 13): [rid, name, W, L, PF, Max PF].
const NOW = [
  [1, "Isaac", 5, 8, 1680.95, 1917.65], [2, "Paige", 5, 8, 1557.9, 1657.75],
  [3, "Charlie", 9, 4, 1608.45, 1965.85], [4, "Ethan", 9, 4, 2083.85, 2527.05],
  [5, "Jacques", 10, 3, 1706.15, 2004.1], [6, "Seth", 8, 5, 1788.6, 2104.1],
  [7, "John", 2, 11, 1065.05, 1358.7], [8, "Dave", 11, 2, 2060.65, 2291.15],
  [9, "Joseph", 1, 12, 1324.25, 1768.75], [10, "Simon", 5, 8, 1543.75, 1787.65],
  [11, "Jake", 4, 9, 1499.25, 1920.45], [12, "Henry", 9, 4, 2122.5, 2467.2],
];
// 2025 final: same shape, plus the decided bracket.
const S2025 = [
  [1, "Isaac", 8, 6, 1674.9, 1998.5], [2, "Paige", 1, 13, 1415.05, 1658.25],
  [3, "Charlie", 5, 9, 1713.75, 2000.1], [4, "Ethan", 10, 4, 2095.35, 2437.8],
  [5, "Jacques", 8, 6, 1981.7, 2208.4], [6, "Seth", 9, 5, 1911.55, 2123.95],
  [7, "John", 7, 7, 1836.95, 2237.4], [8, "Dave", 4, 10, 1546.45, 1794.65],
  [9, "Joseph", 6, 8, 1794.4, 2129.85], [10, "Simon", 9, 5, 1780.6, 2077.45],
  [11, "Jake", 7, 7, 1822.0, 2168.1], [12, "Henry", 10, 4, 2129.99, 2594.35],
];
const BRACKET_2025 = [
  { r: 1, p: null, w: 10, l: 5 }, { r: 1, p: null, w: 6, l: 7 },
  { r: 2, p: null, w: 10, l: 12 }, { r: 2, p: null, w: 4, l: 6 },
  { r: 2, p: 5, w: 5, l: 7 }, { r: 3, p: 1, w: 4, l: 10 }, { r: 3, p: 3, w: 12, l: 6 },
];
const NAME = Object.fromEntries(NOW.map(([rid, name]) => [rid, name]));
const season = (year, rows, extra = {}) => ({
  season: String(year), playoff_teams: 6, drafts: [], winners_bracket: [],
  rosters: rows.map(([roster_id, , wins, losses, fpts, ppts]) => ({ roster_id, wins, losses, ties: 0, fpts, ppts })),
  ...extra,
});
const bySlot = fin => Object.entries(fin.slot).sort((a, b) => a[1] - b[1]).map(([rid]) => NAME[rid]);

test("live standings project the 2027 order: non-playoff by Max PF, playoff seeds reversed", () => {
  const fin = projectedFinish(season(2026, NOW));
  assert.deepEqual(bySlot(fin), ["John", "Paige", "Joseph", "Simon", "Isaac", "Jake",
    "Seth", "Charlie", "Ethan", "Jacques", "Henry", "Dave"]);
  assert.equal(fin.slot[2], 2);   // Paige 1.02
  assert.equal(fin.place[8], 1);  // Dave, the 1 seed, projects to win it
});

test("replaying 2025 (final bracket) reproduces the real 2026 draft order", () => {
  const fin = projectedFinish(season(2025, S2025, { winners_bracket: BRACKET_2025 }));
  assert.deepEqual(bySlot(fin), ["Paige", "Dave", "Isaac", "Charlie", "Joseph", "Jake",
    "Jacques", "John", "Seth", "Henry", "Simon", "Ethan"]);
});

test("a team knocked out of the title path drops below the teams still alive", () => {
  // Henry (2 seed) loses round 1 to Seth: he can finish 5th at best.
  const fin = projectedFinish(season(2026, NOW, { winners_bracket: [{ r: 1, p: null, w: 6, l: 12 }] }));
  assert.ok(fin.place[12] >= 5);
  assert.ok(fin.place[6] < fin.place[12]);
});

test("no games yet: no projection", () => {
  assert.equal(projectedFinish(season(2027, NOW.map(([r, n]) => [r, n, 0, 0, 0, 0]))), null);
});

test("next season's tiers follow the projected slot of the ORIGINAL owner", () => {
  const tier = pickTierFn([season(2025, S2025), season(2026, NOW)], {});
  assert.equal(tier(2027, 2), "early");   // Paige 1.02
  assert.equal(tier(2027, 12), "late");   // Henry 1.11
  assert.equal(tier(2027, 6), "mid");     // Seth 1.07
  assert.equal(tier("2027", 7), "early"); // Sleeper sends seasons as strings
  // Pick value ordering with the stored KTC values (2027 1sts).
  const picks = { "2027|early|1": 6579, "2027|mid|1": 5476, "2027|late|1": 4895 };
  const val = rid => picks[`2027|${tier(2027, rid)}|1`];
  assert.ok(val(2) > val(12), "Paige's 1st must beat Henry's");
  for (let a = 1; a <= 12; a++) for (let b = 1; b <= 12; b++) {
    const sa = projectedFinish(season(2026, NOW)).slot;
    if (sa[a] < sa[b]) assert.ok(val(a) >= val(b), `${NAME[a]} (1.${sa[a]}) vs ${NAME[b]} (1.${sa[b]})`);
  }
});

test("later seasons use contender rank (1 = best lineup → late); current season uses the set draft order", () => {
  const draft = { rounds: 3, status: "complete", slot_to_roster_id: { 1: 2, 12: 4 } };
  const tier = pickTierFn([season(2026, NOW, { drafts: [draft] })], { 12: 1, 7: 12 });
  assert.equal(tier(2028, 12), "late");
  assert.equal(tier(2028, 7), "early");
  assert.equal(tier(2028, 3), "mid");     // no rank: mid
  assert.equal(tier(2026, 2), "early");
  assert.equal(tier(2026, 4), "late");
});

test("offseason before the draft order is set: this season's picks follow last season's finish", () => {
  const fresh = season(2026, NOW.map(([r, n]) => [r, n, 0, 0, 0, 0]),
    { drafts: [{ rounds: 3, status: "pre_draft", slot_to_roster_id: {} }] });
  const tier = pickTierFn([season(2025, S2025, { winners_bracket: BRACKET_2025 }), fresh], {});
  assert.equal(tier(2026, 2), "early");  // Paige finished last in 2025
  assert.equal(tier(2026, 4), "late");   // Ethan won it
});

test("pick years run through the furthest season with traded picks", () => {
  assert.deepEqual([...futurePickYears(2026, [{ season: "2029" }, { season: "2027" }])], [2026, 2027, 2028, 2029]);
  assert.deepEqual([...futurePickYears(2026, [])], [2026, 2027, 2028]);
});
