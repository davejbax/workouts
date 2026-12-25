// Works out exactly which characters the app can display, by running its render code in Node
// against a tiny DOM stand-in for every route and collecting the visible text.
import WORKOUTS from "../src/data.js";

export async function usedChars() {
  const html = [];
  const app = {
    dataset: {},
    set innerHTML(v) { html.push(v); },
    querySelector: () => null,
    addEventListener() {},
  };
  let onHashChange;
  const g = globalThis;
  const saved = { document: g.document, location: g.location, addEventListener: g.addEventListener, scrollTo: g.scrollTo, localStorage: g.localStorage, DEV: g.DEV };
  Object.assign(g, {
    DEV: true,
    document: { getElementById: () => app, addEventListener() {}, title: "" },
    location: { hash: "" },
    addEventListener: (type, fn) => type === "hashchange" && (onHashChange = fn),
    scrollTo() {},
    localStorage: { getItem: () => null, setItem() {} },
  });

  try {
    await import(`../src/app.js?glyphs=${Date.now()}`);
    for (const w of WORKOUTS) {
      for (const hash of [`#/w/${w.id}`, ...Array.from({ length: 40 }, (_, i) => `#/w/${w.id}/${i + 1}`)]) {
        g.location.hash = hash;
        onHashChange();
      }
      html.push(g.document.title);
    }
  } finally {
    Object.assign(g, saved);
  }

  const text = html
    .join(" ")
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
