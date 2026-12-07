import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Run the owner-name block of index.html's inline script on its own.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("const OWNER_NAME_BY_ID");
const end = html.indexOf("function fmtDate");
assert.ok(start > 0 && end > start, "owner-name block not found in index.html");
function load(isDefault) {
  const ctx = { IS_DEFAULT_LEAGUE: isDefault };
  vm.runInNewContext(html.slice(start, end) + ";this.name = u => canonicalOwnerName(userDisplay(u));", ctx);
  return ctx.name;
}

test("a mapped user_id shows the real name whatever the team is called", () => {
  const name = load(true);
  assert.equal(name({ user_id: "441097256750280704", display_name: "jyouakim", team_name: "Katseye Dad" }), "Jake");
  assert.equal(name({ user_id: "441097256750280704", display_name: "renamed", team_name: "Brand New Team" }), "Jake");
});

test("unmapped users fall back to the name merges, then the raw Sleeper name", () => {
  const name = load(true);
  assert.equal(name({ user_id: "1", display_name: "x", team_name: "Swiftie Dad" }), "Jake");
  assert.equal(name({ user_id: "1", display_name: "newguy", team_name: "Unknown FC" }), "Unknown FC");
  assert.equal(name({ user_id: "1", display_name: "newguy", team_name: null }), "newguy");
  assert.equal(name(null), "—");
});

test("other leagues keep raw Sleeper names", () => {
  const name = load(false);
  assert.equal(name({ user_id: "441097256750280704", display_name: "jyouakim", team_name: "Katseye Dad" }), "Katseye Dad");
});
