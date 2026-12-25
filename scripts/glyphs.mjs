// Works out exactly which characters the app can display, by running the same HTML builders the
// app uses (src/views.js) for every screen and collecting the visible text.
import { WORKOUTS, homeHTML, workoutHTML } from "../src/views.js";

export async function usedChars() {
  const html = [homeHTML(), "Workouts", ...WORKOUTS.flatMap((w) => [workoutHTML(w), w.name])].join(" ");
  const text = html
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const chars = new Set();
  // Uppercase forms too, for headings styled with text-transform: uppercase.
  for (const ch of text) if (ch.trim() || ch === " ") chars.add(ch).add(ch.toUpperCase());
  return [...chars].sort().join("");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const c = await usedChars();
  console.log(c.length, JSON.stringify(c));
}
