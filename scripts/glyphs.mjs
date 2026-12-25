// Works out exactly which characters the app can display, by running the same HTML builders the
// app uses (src/views.js) for every screen and collecting the visible text, plus CSS content strings.
import { readFileSync } from "node:fs";
import { WORKOUTS, homeHTML, workoutHTML } from "../src/views.js";

export async function usedChars() {
  const html = [homeHTML("0123456789abcdef-dirty"), "Workouts", ...WORKOUTS.flatMap((w) => [workoutHTML(w), w.name])].join(" ");
  const text = html
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  // Plus any text the CSS draws itself, e.g. content: "–" bullets.
  const css = readFileSync(new URL("../src/app.css", import.meta.url), "utf8");
  const cssText = [...css.matchAll(/content:\s*"([^"]*)"/g)].map((m) => m[1]).join("");
  const chars = new Set(cssText);
  // Uppercase forms too, for headings styled with text-transform: uppercase.
  for (const ch of text) if (ch.trim() || ch === " ") chars.add(ch).add(ch.toUpperCase());
  return [...chars].sort().join("");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const c = await usedChars();
  console.log(c.length, JSON.stringify(c));
}
