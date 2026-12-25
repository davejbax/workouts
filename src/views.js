// Pure HTML builders, with no DOM access, so the build can also run them to find the font glyphs.
import WORKOUTS from "./data.js";

export { WORKOUTS };

export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const svg = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  prev: svg('<path d="M15 5l-7 7 7 7"/>'),
  next: svg('<path d="M9 5l7 7-7 7"/>'),
  list: svg('<path d="M5 7h14M5 12h14M5 17h14"/>'),
  focus: svg('<circle cx="12" cy="12" r="7"/>'),
  home: svg('<path d="M4 11.5L12 5l8 6.5"/><path d="M6.5 10v9.5h11V10"/>'),
};

const list = (items, cls) =>
  items && items.length ? `<ul class="${cls}">${items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : "";

// Focus pages: a warm-up section is one page; every other exercise gets its own page.
// Each page records the section and item positions it covers, which the list rows look up.
// (Nothing is stored on the exercise objects: the warm-up ones are shared between workouts.)
export function pagesOf(w) {
  if (w._pages) return w._pages;
  const pages = [];
  w.sections.forEach((s, si) => {
    if (s.kind === "warmup") pages.push({ type: "warmup", items: s.items, keys: s.items.map((_, i) => `${si}.${i}`) });
    else s.items.forEach((it, i) => pages.push({ type: "ex", item: it, keys: [`${si}.${i}`] }));
  });
  return (w._pages = pages);
}

// version: the git commit the build came from (filled in by build.mjs).
export function homeHTML(version) {
  const row = (w) => `<li><a href="#/w/${w.id}">${esc(w.name)}</a></li>`;
  const main = WORKOUTS.filter((w) => w.group === "main");
  const other = WORKOUTS.filter((w) => w.group !== "main");
  return `<header class="top"><h1>Workouts</h1></header>
    <ul class="home">${main.map(row).join("")}</ul>
    ${other.length ? `<h2 class="eyebrow inset">Other</h2><ul class="home">${other.map(row).join("")}</ul>` : ""}
    <footer class="version">Version: ${esc(version)}</footer>`;
}

const meta = (it) => [it.rir && `RIR ${it.rir}`, it.rest && `Rest ${it.rest}`].filter(Boolean);

function listHTML(w) {
  const pageOf = {};
  pagesOf(w).forEach((p, n) => p.keys.forEach((k) => (pageOf[k] = n)));
  const row = (it, i, si) => `<button class="row" data-page="${pageOf[`${si}.${i}`]}">
      <span class="name">${esc(it.name)}</span>
      <span class="meta"><b>${esc(it.sets)}</b>${meta(it).map((m) => ` · ${esc(m)}`).join("")}</span>
    </button>`;
  return `<section class="list" hidden>
    <h1 class="eyebrow">${esc(w.name)}</h1>
    ${w.sections
      .map((s, si) => `<h2 class="eyebrow">${esc(s.title)}</h2><div class="rows">${s.items.map((it, i) => row(it, i, si)).join("")}</div>`)
      .join("")}
    ${w.notes ? `<h2 class="eyebrow">Notes</h2>${list(w.notes, "notes")}` : ""}
  </section>`;
}

function pageHTML(p) {
  if (p.type === "warmup") {
    return `<section class="page wu-page" hidden><ul class="wu">${p.items
      .map(
        (it) => `<li><div class="wu-head"><h2>${esc(it.name)}</h2><span>${esc(it.sets)}</span></div>
          ${list(it.cues, "cues")}${list(it.notes, "notes")}</li>`
      )
      .join("")}</ul></section>`;
  }
  const it = p.item;
  const stats = [
    ["Sets", it.sets],
    ["RIR", it.rir],
    ["Rest", it.rest],
  ].filter((s) => s[1]);
  return `<section class="page" hidden>
    <h2 class="ex">${esc(it.name)}</h2>
    ${it.detail ? `<p class="detail">${esc(it.detail)}</p>` : ""}
    <dl class="stats">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    ${list(it.cues, "cues")}${list(it.notes, "notes")}
  </section>`;
}

// Every exercise page of every workout, for measuring one shared text scale (see app.js).
export function measureHTML() {
  return WORKOUTS.flatMap((w) => pagesOf(w).filter((p) => p.type === "ex").map(pageHTML))
    .join("")
    .replaceAll(" hidden>", ">");
}

export function workoutHTML(w) {
  return `${listHTML(w)}
    ${pagesOf(w).map(pageHTML).join("")}
    <nav class="bar">
      <button data-act="back" aria-label="Back to workouts">${ICON.home}</button>
      <button data-act="prev" aria-label="Previous exercise">${ICON.prev}</button>
      <button data-act="toggle" class="toggle" aria-label="Switch view"><span class="to-list">${ICON.list}</span><span class="to-focus">${ICON.focus}</span></button>
      <button data-act="next" aria-label="Next exercise">${ICON.next}</button>
    </nav>`;
}
