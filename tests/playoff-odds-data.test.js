// The /playoff-odds snapshot (scripts/playoff-odds-export.py) must stay internally consistent.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const d = JSON.parse(fs.readFileSync(new URL("../playoff-odds/data.json", import.meta.url)));
// no-vig American odds -> probability
const prob = s => (s.startsWith("-") ? -+s / (-+s + 100) : 100 / (+s + 100));

test("six seeded teams whose title odds sum to 100%", () => {
  assert.deepEqual(d.teams.map(t => t.seed).sort(), [1, 2, 3, 4, 5, 6]);
  const sum = d.teams.reduce((a, t) => a + t.champ, 0);
  assert.ok(Math.abs(sum - 1) < 0.002, `sum ${sum}`);
  for (const t of d.teams) {
    assert.ok(t.champ <= t.final && t.final <= t.semi, t.name);
    assert.ok(Math.abs(prob(t.odds) - t.champ) < 0.01, `${t.name} ${t.odds} vs ${t.champ}`);
  }
});

test("each team has 3 weeks of 9-slot lineups with matching totals", () => {
  for (const t of d.teams) {
    assert.equal(t.weeks.length, 3);
    for (const w of t.weeks) {
      assert.equal(w.starters.length, 9);
      const sum = w.starters.reduce((a, s) => a + s.pts, 0);
      assert.ok(Math.abs(sum - w.total) < 0.6, `${t.name} ${sum} vs ${w.total}`);
    }
  }
});

test("matchup lines reference real teams and fair moneylines", () => {
  const ids = new Set(d.teams.map(t => t.id));
  for (const g of [...d.w15, ...d.w16, ...d.final]) {
    assert.ok(ids.has(g.a) && ids.has(g.b) && (g.fav === g.a || g.fav === g.b));
    assert.ok(Math.abs(prob(g.mlA) - g.pA) < 0.01, `${g.a}v${g.b}`);
  }
  assert.ok(Math.abs(d.final.reduce((a, g) => a + g.meet, 0) - 1) < 0.002);
});

test("week 16 semis are reseeded: 1 seed plays the lowest seed left, for all 4 week-15 outcomes", () => {
  const seed = Object.fromEntries(d.teams.map(t => [t.seed, t.id]));
  const seedOf = Object.fromEntries(d.teams.map(t => [t.id, t.seed]));
  const key = (a, b) => `${a}-${b}`;
  const want = new Map();
  for (const a of [seed[3], seed[6]]) for (const b of [seed[4], seed[5]]) {
    const [hi, lo] = [a, b].sort((x, y) => seedOf[x] - seedOf[y]);
    for (const pr of [key(seed[1], lo), key(seed[2], hi)]) want.set(pr, [...(want.get(pr) || []), [a, b]]);
  }
  assert.deepEqual(new Set(d.w16.map(g => key(g.a, g.b))), new Set(want.keys()));
  assert.ok(!want.has(key(seed[1], seed[3])) && !want.has(key(seed[2], seed[6])));
  const p15 = Object.fromEntries(d.w15.flatMap(g => [[g.a, g.pA], [g.b, 1 - g.pA]]));
  for (const g of d.w16) {
    const outs = want.get(key(g.a, g.b));
    assert.deepEqual(g.when, outs[0].filter(w => outs.every(o => o.includes(w))), `${g.a}v${g.b} condition`);
    const p = outs.reduce((s, [a, b]) => s + p15[a] * p15[b], 0);  // independent week-15 games
    assert.ok(Math.abs(g.meet - p) < 0.01, `${g.a}v${g.b} meet ${g.meet} vs ${p}`);
  }
});
