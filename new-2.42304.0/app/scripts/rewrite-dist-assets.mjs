// Vite rewrites its own imports, but public CSS copied from the official
// snapshot keeps root-absolute `url(/assets/...)` values. In a packaged
// Electron app the page is file:///.../dist/index.html, so `/assets` points at
// the filesystem root. Rewrite those URLs to paths relative to each file.
import fs from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");
const assets = path.join(dist, "assets");
const posix = (value) => value.split(path.sep).join("/");

async function filesUnder(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await filesUnder(full));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

function relativeAsset(file, suffix) {
  const target = path.join(assets, suffix.split(/[?#]/, 1)[0]);
  let relative = posix(path.relative(path.dirname(file), target));
  if (!relative.startsWith(".")) relative = `./${relative}`;
  const tail = suffix.slice(suffix.split(/[?#]/, 1)[0].length);
  return relative + tail;
}

const files = await filesUnder(dist);
let changed = 0;
for (const file of files) {
  if (!/\.(?:html|css)$/.test(file)) continue;
  const before = await fs.readFile(file, "utf8");
  let after = before;
  if (file.endsWith(".html")) {
    after = after.replace(/\b(href|src)="\/assets\/([^"]+)"/g, (_, attr, suffix) => `${attr}="${relativeAsset(file, suffix)}"`);
  } else {
    after = after.replace(/url\((["']?)\/assets\/([^)"']+)\1\)/g, (_, quote, suffix) => `url(${quote}${relativeAsset(file, suffix)}${quote})`);
  }
  if (after !== before) {
    await fs.writeFile(file, after);
    changed += 1;
  }
}
console.log(`Rewrote packaged asset URLs in ${changed} file${changed === 1 ? "" : "s"}.`);
