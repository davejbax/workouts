// Builds src/ into dist/:
//   - app.js (+ data.js) bundled and minified with esbuild
//   - app.css minified and inlined into index.html, which is whitespace-collapsed
//   - the font subset to exactly the characters the app displays (variable weight axis kept)
//   - sw.js minified, with the asset list and a content-hash cache name filled in
//
//   node build.mjs            production build
//   node build.mjs --serve    production build, served on :8787 (service worker on, for offline testing)
//   node build.mjs --dev      dev build (no service worker), served on :8787, rebuilt on change

import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, watch, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import * as esbuild from "esbuild";
import subsetFont from "subset-font";
import { usedChars } from "./scripts/glyphs.mjs";

const SRC = "src";
const OUT = "dist";
const dev = process.argv.includes("--dev");
const serve = dev || process.argv.includes("--serve");
const COPY = ["manifest.webmanifest", "icon.svg", "icon-180.png", "icon-192.png", "icon-512.png"];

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

  // Font: only the characters the app can actually display (found by rendering every route),
  // only the kerning feature, no hinting, and the weight axis limited to what the CSS uses.
  const chars = await usedChars();
  const fontIn = readFileSync(join(SRC, "fonts/bricolage.woff2"));
  // The dev build ships the whole font: faster, and never stale while data.js is being edited.
  const fontOut = dev ? fontIn : await subsetFont(fontIn, chars, {
    targetFormat: "woff2",
    keepFeatures: ["kern"],
    noLayoutClosure: true,
    noHinting: true,
    dropTables: ["GSUB", "STAT"],
    variationAxes: { wght: { min: 400, max: 700 } },
  });
  writeFileSync(join(OUT, "fonts/bricolage.woff2"), fontOut);

  for (const f of COPY) cpSync(join(SRC, f), join(OUT, f));

  // Service worker: precache everything; the cache name changes whenever any output changes.
  const assets = files(OUT).map((p) => "/" + relative(OUT, p).replaceAll("\\", "/"));
  const hash = createHash("sha256");
  for (const a of assets.sort()) hash.update(a).update(readFileSync(join(OUT, a)));
  const sw = read("sw.js")
    .replace('"__CACHE__"', JSON.stringify("workout-" + hash.digest("hex").slice(0, 10)))
    .replace("__ASSETS__", JSON.stringify(assets.map((a) => (a === "/index.html" ? "/" : a))));
  writeFileSync(join(OUT, "sw.js"), (await esbuild.transform(sw, { loader: "js", minify: true })).code);

  // Report
  const sizes = files(OUT).map((p) => [relative(OUT, p), statSync(p).size]);
  const total = sizes.reduce((s, [, n]) => s + n, 0);
  console.log(sizes.map(([f, n]) => `  ${f.padEnd(26)} ${kb(n).padStart(9)}`).join("\n"));
  console.log(
    `  ${"total".padEnd(26)} ${kb(total).padStart(9)}   (font ${kb(fontIn.length)} → ${kb(fontOut.length)}, ${chars.length} glyphs)` +
      `\n  built in ${Math.round(performance.now() - t0)} ms${dev ? " (dev)" : ""}`
  );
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
