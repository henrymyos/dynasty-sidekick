import { test } from "node:test";
import assert from "node:assert/strict";
import { minifyInlineScripts } from "../scripts/minify-inline.mjs";

test("minifies inline scripts, keeps globals, leaves src scripts and markup alone", async () => {
  const html = `<p>hi</p><script src="x.js"></script><script>
  function render(longName) { const s = "<\\/script>"; return longName + s; }
  </script><b>end</b>`;
  const out = await minifyInlineScripts(html);
  assert.ok(out.startsWith(`<p>hi</p><script src="x.js"></script><script>`));
  assert.ok(out.endsWith(`</script><b>end</b>`));
  assert.match(out, /function render\(/);
  assert.ok(!out.includes("longName"));
  assert.equal(out.match(/<\/script>/g).length, 2); // the string's </script> is escaped
});
