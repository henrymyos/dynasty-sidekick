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
});

// Family Dynasty's rule (index.html seedStandings, home branch): every pick comes from the teams left;
// odd seeds = best record (points for breaks ties), even seeds = most points for.
const altSeeds = (field, n = 6) => {
  const pct = t => (t.w + 0.5 * t.t) / (t.w + t.l + t.t || 1);
  const left = [...field], out = [];
  for (let i = 0; i < n && left.length; i++) {
    left.sort(i % 2 === 0 ? (a, b) => pct(b) - pct(a) || b.pf - a.pf : (a, b) => b.pf - a.pf);
    out.push(left.shift().id);
  }
  return out;
};
const F = (id, w, l, pf, t = 0) => ({ id, w, l, t, pf });

test("seeding rule: 1,3,5 best record, 2,4,6 most points, record ties on points for (tie cases)", () => {
  // a points seat can go to a worse record; a seeded team is not re-used
  assert.deepEqual(altSeeds([F("a", 12, 2, 1900), F("b", 10, 4, 2000), F("c", 11, 3, 1500), F("d", 9, 5, 1800), F("e", 9, 5, 1700), F("f", 8, 6, 1950), F("g", 7, 7, 1600)]), ["a", "b", "c", "f", "d", "e"]);
  // record tie: more points wins the record seat; the other tied team can still take a later seat
  assert.deepEqual(altSeeds([F("a", 10, 4, 1800), F("b", 10, 4, 1900), F("c", 9, 5, 1500), F("d", 9, 5, 1600), F("e", 8, 6, 1400), F("f", 8, 6, 1300)]), ["b", "a", "d", "c", "e", "f"]);
  // ties count half a win
  assert.deepEqual(altSeeds([F("a", 9, 4, 1000, 1), F("b", 10, 4, 900), F("c", 9, 5, 1100)]).slice(0, 1), ["b"]);
  assert.deepEqual(altSeeds([F("a", 9, 4, 1000, 1), F("b", 9, 5, 2000), F("c", 8, 6, 3000)]), ["a", "c", "b"]);
  assert.deepEqual(altSeeds([F("a", 13, 1, 1000), F("b", 3, 11, 2500), F("c", 12, 2, 900), F("d", 11, 3, 800)]), ["a", "b", "c", "d"]);
});

test("this league's seeds follow that rule over all 12 teams; labels and the tie note match", () => {
  assert.equal(d.field.length, 12);
  assert.ok(d.field.every(t => t.w + t.l + t.t === 14), "week 14 counted once");
  const want = altSeeds(d.field);
  assert.deepEqual([...d.teams].sort((a, b) => a.seed - b.seed).map(t => t.id), want);
  for (const t of d.teams) {
    assert.equal(t.earned, t.seed % 2 ? "Best record" : "Most points", t.name);
    const f = d.field.find(x => x.id === t.id);
    assert.deepEqual([t.w, t.l, t.t, t.pf], [f.w, f.l, f.t, f.pf], t.name);
  }
  // the seeded six are the six best records (points for second): the rule orders the field, it does not change who is in
  const top6 = [...d.field].sort((a, b) => b.w - a.w || b.pf - a.pf).slice(0, 6).map(t => t.id);
  assert.deepEqual([...top6].sort((a, b) => a - b), [...want].sort((a, b) => a - b));
  // tie: both 9-5 teams; the higher points for takes the record seat
  const nine = d.teams.filter(t => t.w === 9 && t.l === 5).sort((a, b) => b.pf - a.pf);
  assert.ok(nine.length === 2 && nine[0].seed < nine[1].seed && nine[0].earned === "Best record");
  assert.equal(d.ties.length, 1);
  assert.ok(d.ties[0].includes(nine[0].name) && d.ties[0].includes(nine[1].name));
});

test("the page and snapshot treat every team the same (no one singled out)", () => {
  const html = fs.readFileSync(new URL("../fcffl-playoff-odds/index.html", import.meta.url), "utf8");
  assert.ok(!("me" in d), "no highlighted team in the data");
  assert.ok(!/Henry|your team|my team|\bme\b/i.test(html), "no personal framing in the page");
  assert.equal(new Set(d.teams.map(t => Object.keys(t).join())).size, 1, "every team has the same fields");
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
