// Works out exactly what text the app can display, by running the same HTML builders the app uses
// (src/views.js) for every screen. Returns the characters the font needs, and every pair of adjacent
// characters, so the font keeps kerning only for pairs that actually occur.
import { readFileSync } from "node:fs";
import { WORKOUTS, homeHTML, workoutHTML } from "../src/views.js";

const decode = (t) =>
  t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

export function textSpec() {
  const html = [homeHTML("0123456789abcdef-dirty"), ...WORKOUTS.map(workoutHTML)]
    .join(" ")
    .replace(/<svg[\s\S]*?<\/svg>/g, "");
  // Runs of text between tags, so pairs never span two elements.
  const runs = html.split(/<[^>]+>/).map(decode).filter((t) => t.trim());
  // Text the CSS uppercases (eyebrow headings, stat labels) is shown in capitals.
  for (const m of html.matchAll(/<(?:h[12] class="eyebrow[^"]*"|dt)>([^<]*)</g)) runs.push(decode(m[1]).toUpperCase());
  // Text the CSS draws itself, e.g. content: "–" bullets.
  const css = readFileSync(new URL("../src/app.css", import.meta.url), "utf8");
  for (const m of css.matchAll(/content:\s*"([^"]+)"/g)) runs.push(m[1]);

  const chars = new Set(" ");
  const pairs = new Set();
  for (const r of runs) {
    for (const ch of r) if (ch.trim()) chars.add(ch);
    for (let i = 0; i < r.length - 1; i++) pairs.add(r[i] + r[i + 1]);
  }
  return { chars: [...chars].sort().join(""), pairs: [...pairs].sort() };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { chars, pairs } = textSpec();
  console.log(chars.length, "chars:", JSON.stringify(chars));
  console.log(pairs.length, "pairs");
}
