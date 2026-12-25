// Builds src/ into dist/:
//   - app.js (+ data.js) bundled and minified with esbuild
//   - app.css minified and inlined into index.html, which is whitespace-collapsed
//   - the font subset to exactly the text the app displays (scripts/font.py, via fontTools)
//   - sw.js minified, with the asset list and a content-hash cache name filled in
//
//   node build.mjs            production build
//   node build.mjs --serve    production build, served on :8787 (service worker on, for offline testing)
//   node build.mjs --dev      dev build (no service worker), served on :8787, rebuilt on change

import { execSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, watch, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import * as esbuild from "esbuild";
import { brotliCompressSync } from "node:zlib";
import { textSpec } from "./scripts/glyphs.mjs";

const SRC = "src";
const OUT = "dist";
const dev = process.argv.includes("--dev");
const serve = dev || process.argv.includes("--serve");
const COPY = ["manifest.webmanifest", "icon.svg", "icon-180.png", "icon-192.png", "icon-512.png"];
// The OS fetches these when installing the app; the page never shows them, so they aren't precached.
const NO_PRECACHE = ["/icon-180.png", "/icon-192.png", "/icon-512.png"];
const WGHT = [400, 650]; // keep in step with the @font-face weight range in app.css
const FONTTOOLS = "fonttools[woff]==4.69.1";

const read = (f) => readFileSync(join(SRC, f), "utf8");
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

// The commit this build comes from, marked -dirty if there are uncommitted changes.
function version() {
  try {
    const sh = (c) => execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return sh("git rev-parse --short HEAD") + (sh("git status --porcelain") ? "-dirty" : "");
  } catch {
    return "unknown";
  }
}

async function build() {
  const t0 = performance.now();
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(join(OUT, "fonts"), { recursive: true });

  // JS
  await esbuild.build({
    entryPoints: [join(SRC, "app.js")],
    outfile: join(OUT, "app.js"),
    bundle: true,
    format: "esm",
    minify: true,
    target: "es2020",
    define: { DEV: String(dev), VERSION: JSON.stringify(version()) },
    legalComments: "none",
  });

  // CSS, inlined into the HTML
  const css = (
    await esbuild.transform(read("app.css"), { loader: "css", minify: true, target: "safari15" })
  ).code.trim();
  const html = read("index.html")
    .replace(/<link rel="stylesheet" href="\/app.css">/, `<style>${css}</style>`)
    .replace(/>\s+</g, "><")
    .trim();
  writeFileSync(join(OUT, "index.html"), html);

  // Font: subset to exactly the text the app can display (found by running views.js for every
  // screen), with kerning kept only for character pairs that occur. The dev build ships the whole
  // font instead: faster, needs no Python, and never stale while data.js is being edited.
  const fontSrc = join(SRC, "fonts/bricolage.woff2");
  const fontDst = join(OUT, "fonts/bricolage.woff2");
  if (dev) cpSync(fontSrc, fontDst);
  else {
    const r = spawnSync("uvx", ["--from", FONTTOOLS, "python", "scripts/font.py", fontSrc, fontDst], {
      input: JSON.stringify({ ...textSpec(), wght: WGHT }),
      stdio: ["pipe", "inherit", "inherit"],
    });
    if (r.status !== 0) throw new Error(`font subsetting failed${r.error ? `: ${r.error.message}` : ""}`);
  }

  for (const f of COPY) cpSync(join(SRC, f), join(OUT, f));

  // Service worker: precache everything; the cache name changes whenever any output changes.
  const assets = files(OUT).map((p) => "/" + relative(OUT, p).replaceAll("\\", "/"));
  const hash = createHash("sha256");
  for (const a of assets.sort()) hash.update(a).update(readFileSync(join(OUT, a)));
  const precache = assets.filter((a) => !NO_PRECACHE.includes(a)).map((a) => (a === "/index.html" ? "/" : a));
  const sw = read("sw.js")
    .replace('"__CACHE__"', JSON.stringify("workout-" + hash.digest("hex").slice(0, 10)))
    .replace("__ASSETS__", JSON.stringify(precache));
  writeFileSync(join(OUT, "sw.js"), (await esbuild.transform(sw, { loader: "js", minify: true })).code);

  // Report: raw size, and what goes over the wire (Cloudflare serves text with Brotli; woff2 and
  // PNG are already compressed). "First load" is what the service worker downloads.
  const rows = files(OUT).map((p) => {
    const b = readFileSync(p);
    const a = "/" + relative(OUT, p).replaceAll("\\", "/");
    const wire = /\.(woff2|png)$/.test(p) ? b.length : brotliCompressSync(b).length;
    return { f: a.slice(1), raw: b.length, wire, first: a === "/sw.js" || precache.includes(a === "/index.html" ? "/" : a) };
  });
  const sum = (k, rs = rows) => rs.reduce((n, r) => n + r[k], 0);
  const first = rows.filter((r) => r.first);
  console.log(`  ${"".padEnd(24)} ${"raw".padStart(8)} ${"brotli".padStart(8)}`);
  for (const r of rows) console.log(`  ${(r.f + (r.first ? "" : " *")).padEnd(24)} ${kb(r.raw).padStart(8)} ${kb(r.wire).padStart(8)}`);
  console.log(`  ${"first load".padEnd(24)} ${kb(sum("raw", first)).padStart(8)} ${kb(sum("wire", first)).padStart(8)}`);
  console.log(`  * not precached\n  built in ${Math.round(performance.now() - t0)} ms${dev ? " (dev)" : ""}`);
}

await build();

if (serve) {
  const ctx = await esbuild.context({});
  const { port } = await ctx.serve({ servedir: OUT, port: 8787 });
  console.log(`\n  http://localhost:${port}`);
  if (dev) {
    let timer;
    watch(SRC, { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => build().catch((e) => console.error(e.message)), 50);
    });
  }
}
