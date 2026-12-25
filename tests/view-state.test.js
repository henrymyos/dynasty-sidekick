import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Runs pieces of index.html's inline script on their own (same idea as the other tests here).
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const slice = (from, to) => {
  const a = html.indexOf(from), b = html.indexOf(to, a);
  assert.ok(a > 0 && b > a, from + " not found in index.html");
  return html.slice(a, b);
};

test("search ignores punctuation, accents and word order; hyphens match a space or nothing", () => {
  const ctx = {};
  vm.runInNewContext(slice("function findText", "// Search field with") + ";this.f = findMatches;", ctx);
  const hit = (q, text) => ctx.f(text, q);
  assert.ok(hit("jamarr chase", "Ja'Marr Chase"));
  assert.ok(hit("smith njigba", "Jaxon Smith-Njigba"));
  assert.ok(hit("SMITH-NJIGBA jaxon", "Jaxon Smith-Njigba"));
  assert.ok(hit("smithnjigba", "Jaxon Smith-Njigba"));
  assert.ok(hit("aj brown", "A.J. Brown"));
  assert.ok(hit("jose", "José Ramírez"));
  assert.ok(hit("henry chase", "Ja'Marr Chase CIN Henry"));
  assert.ok(hit("  ", "Anyone"));
  assert.ok(!hit("chase brown", "Ja'Marr Chase"));
});

function views(savedJson, sleeper) {
  const store = { "dp.view.v1.1": savedJson };
  const ctx = {
    LEAGUE_ID: "1", history: { state: null, replaceState(st) { this.state = st; } },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { if (savedJson === "BLOCKED") throw new Error("blocked"); store[k] = v; } },
  };
  vm.runInNewContext(
    slice("const LS_VIEW", "let state = {") + slice("const WORKSPACE_TABS", "// Sort users") + slice("function isTab", "// Tab row fades")
    + "var state = { workspace: 'team', sleeper: " + JSON.stringify(sleeper || null) + ", waiversFilter: savedFilter(savedView.waivers) };"
    + "this.open = ws => { " + slice("  if (!isTab(ws, state.view)) {", "  // Live-draft polling only") + " return state.view; };"
    + "this.api = { state, saveView };", ctx);
  return { open: ctx.open, ...ctx.api, store, history: ctx.history };
}

test("the last tab and filter come back", () => {
  const v = views('{"tabs":{"team":"waivers","drafts":"trades"},"waivers":"RB"}');
  assert.equal(v.open("team"), "waivers");
  assert.equal(v.state.waiversFilter, "RB");
  v.saveView();
  assert.deepEqual(JSON.parse(v.store["dp.view.v1.1"]).tabs, { team: "waivers", drafts: "trades" });
  assert.equal(v.history.state.ownTab, true);
  assert.equal(v.open("drafts"), "trades");
});

test("a missing tab, unknown filter or broken save falls back to the defaults", () => {
  for (const saved of [null, "not json", "null", "5", '{"tabs":7}', '{"tabs":{"team":"gone"},"waivers":"K"}', "BLOCKED"]) {
    const v = views(saved);
    assert.equal(v.open("team"), "teams", String(saved));
    assert.equal(v.state.waiversFilter, "ALL");
    v.saveView();   // never throws, and never stores a tab nobody picked
    assert.ok(!String(v.store["dp.view.v1.1"]).includes('"team":"teams"'));
    assert.equal(v.open("drafts"), "overview");
  }
});

test("first visit opens the live draft only while one is running", () => {
  const drafts = status => ({ seasons: [{ drafts: [{ status }] }] });
  assert.equal(views(null, drafts("drafting")).open("team"), "liveDraft");
  assert.equal(views(null, drafts("complete")).open("team"), "teams");
  assert.equal(views('{"tabs":{"team":"lineup"}}', drafts("drafting")).open("team"), "lineup");
});

test("undo restores every side of a trade, and an empty trade offers none", () => {
  const ctx = {};
  vm.runInNewContext(
    "var state = {}, undo = null, renders = 0; const render = () => { renders++; }; const showUndo = (what, fn) => { undo = fn; };"
    + slice("function tcPieces", "function tcDecode")
    + ";this.run = t => { state.trade = t; undo = null; tcReplace('x', () => { state.trade.teams.pop(); Object.values(state.trade.recv).forEach(s => s.clear()); state.trade.q.a = ''; });"
    + " const after = tcEncode(state.trade); if (undo) undo(); return { after, back: tcEncode(state.trade), q: state.trade.q.a, offered: !!undo, renders }; };", ctx);
  const full = ctx.run({ teams: ["a", "b"], recv: { a: new Set(["1", "2"]), b: new Set(["3"]) }, q: { a: "jo" } });
  assert.deepEqual({ ...full }, { after: "trade=a~", back: "trade=a~1,2|b~3", q: "jo", offered: true, renders: 2 });
  assert.equal(ctx.run({ teams: ["a", "b"], recv: { a: new Set(), b: new Set() }, q: {} }).offered, false);
});
