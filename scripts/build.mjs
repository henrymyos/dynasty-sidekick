// Vercel build (vercel.json buildCommand): copy the static site into public/ (the output directory) and minify
// index.html's inline script there. Source, config and api/ stay out of the output, as before the build step.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { minifyInlineScripts } from "./minify-inline.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public");
const SKIP = new Set(["api", "node_modules", "public", "scripts", "sheets", "tests", "package.json", "package-lock.json", "vercel.json", "README.md"]);

fs.rmSync(OUT, { recursive: true, force: true });
for (const name of fs.readdirSync(ROOT)) {
  if (name.startsWith(".") || SKIP.has(name)) continue;
  fs.cpSync(path.join(ROOT, name), path.join(OUT, name), { recursive: true });
}
const index = path.join(OUT, "index.html");
const before = fs.readFileSync(index, "utf8");
const after = await minifyInlineScripts(before);
fs.writeFileSync(index, after);
console.log(`public/: ${fs.readdirSync(OUT).join(", ")}\nindex.html ${Buffer.byteLength(before)} -> ${Buffer.byteLength(after)} B`);
