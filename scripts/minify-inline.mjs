// Minifies every inline <script> (no src) in an HTML file. Vercel runs it at build time on its copy of index.html,
// so the repo keeps the readable source:  node scripts/minify-inline.mjs <in.html> [out.html]  (out defaults to in)
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { minify } from "terser";

const INLINE = /<script>([\s\S]*?)<\/script>/g;

export async function minifyInlineScripts(html) {
  const blocks = [...html.matchAll(INLINE)];
  if (!blocks.length) throw new Error("no inline <script> found");
  let out = "", last = 0;
  for (const m of blocks) {
    // Classic script: top-level names stay global (toplevel: false), so cross-script and console use keeps working.
    const { code } = await minify(m[1], { compress: true, mangle: true, format: { inline_script: true } });
    out += html.slice(last, m.index) + `<script>${code}</script>`;
    last = m.index + m[0].length;
  }
  return out + html.slice(last);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [src, dest = src] = process.argv.slice(2);
  if (!src) { console.error("usage: node scripts/minify-inline.mjs <in.html> [out.html]"); process.exit(2); }
  const before = fs.readFileSync(src, "utf8");
  const after = await minifyInlineScripts(before);
  fs.writeFileSync(dest, after);
  console.log(`${src}: ${Buffer.byteLength(before)} -> ${Buffer.byteLength(after)} B`);
}
