// The /fcffl-playoff-odds snapshot (scripts/fcffl-playoff-odds-export.py) must stay consistent AND follow the league's bracket rules:
// 6 teams, weeks 15-17, seeds 1-2 bye, 3v6 and 4v5, week 16 reseeds (1 seed plays the lowest seed left, 2 seed the other winner).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const d = JSON.parse(fs.readFileSync(new URL("../fcffl-playoff-odds/data.json", import.meta.url)));
const prob = s => (s.startsWith("-") ? -+s / (-+s + 100) : 100 / (+s + 100));
const seed = Object.fromEntries(d.teams.map(t => [t.seed, t.id]));
const seedOf = Object.fromEntries(d.teams.map(t => [t.id, t.seed]));

test("six seeded teams, title odds sum to 100%, no earlier week double counted", () => {
  assert.deepEqual(d.teams.map(t => t.seed).sort(), [1, 2, 3, 4, 5, 6]);
  assert.ok(Math.abs(d.teams.reduce((a, t) => a + t.champ, 0) - 1) < 0.002);
  for (const t of d.teams) {
    assert.ok(t.champ <= t.final && t.final <= t.semi + 1e-9 || t.seed <= 2, t.name);
    assert.ok(Math.abs(prob(t.odds) - t.champ) < 0.01, `${t.name} ${t.odds}`);
    assert.equal(t.w + t.l, 14, `${t.name} must have exactly 14 games (week 14 counted once)`);
  }
  // seeds follow record, then points for
  const order = [...d.teams].sort((a, b) => a.seed - b.seed);
  for (let i = 1; i < order.length; i++) {
    const [x, y] = [order[i - 1], order[i]];
    assert.ok(x.w > y.w || (x.w === y.w && x.pf >= y.pf), `${x.name} before ${y.name}`);
  }
});

test("each team has 3 weeks of 8-slot lineups (QB RB RB WR WR TE FLEX FLEX) with matching totals", () => {
  for (const t of d.teams) {
    assert.equal(t.weeks.length, 3);
    for (const w of t.weeks) {
      assert.deepEqual(w.starters.map(s => s.slot), ["QB", "RB", "RB", "WR", "WR", "TE", "FLEX", "FLEX"]);
      assert.ok(Math.abs(w.starters.reduce((a, s) => a + s.pts, 0) - w.total) < 0.6, t.name);
      assert.ok(w.starters.every(s => s.av >= 0.5), "no out players in a lineup");
    }
  }
});

test("round 1 is 3v6 and 4v5, with seeds 1-2 on a bye; Sleeper's bracket agrees", () => {
  const pairs = d.w15.map(g => [seedOf[g.a], seedOf[g.b]].sort((x, y) => x - y).join("v")).sort();
  assert.deepEqual(pairs, ["3v6", "4v5"]);
  assert.deepEqual([...d.sleeperBracket.byes].sort(), [seed[1], seed[2]].sort());
  assert.deepEqual(d.sleeperBracket.round1.map(p => [...p].sort().join()).sort(), [[seed[3], seed[6]], [seed[4], seed[5]]].map(p => [...p].sort().join()).sort());
  assert.equal(d.sleeperBracket.reseeds, true);
});

test("week 16 semis are reseeded for all 4 week-15 outcomes", () => {
  const key = (a, b) => `${a}-${b}`, want = new Map();
  for (const a of [seed[3], seed[6]]) for (const b of [seed[4], seed[5]]) {
    const [hi, lo] = [a, b].sort((x, y) => seedOf[x] - seedOf[y]);
    for (const pr of [key(seed[1], lo), key(seed[2], hi)]) want.set(pr, [...(want.get(pr) || []), [a, b]]);
  }
  assert.deepEqual(new Set(d.w16.map(g => key(g.a, g.b))), new Set(want.keys()));
  assert.ok(!want.has(key(seed[1], seed[3])) && !want.has(key(seed[2], seed[6])), "1 never meets 3, 2 never meets 6");
  const p15 = Object.fromEntries(d.w15.flatMap(g => [[g.a, g.pA], [g.b, 1 - g.pA]]));
  for (const g of d.w16) {
    const outs = want.get(key(g.a, g.b));
    assert.deepEqual(g.when, outs[0].filter(w => outs.every(o => o.includes(w))));
    const p = outs.reduce((s, [a, b]) => s + p15[a] * p15[b], 0);
    assert.ok(Math.abs(g.meet - p) < 0.01, `${g.a}v${g.b} ${g.meet} vs ${p}`);
    assert.ok(Math.abs(prob(g.mlA) - g.pA) < 0.01);
  }
  assert.ok(Math.abs(d.w16.reduce((a, g) => a + g.meet, 0) - 2) < 0.002);
  assert.ok(Math.abs(d.final.reduce((a, g) => a + g.meet, 0) - 1) < 0.002);
});
