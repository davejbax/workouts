import WORKOUTS from "./data.js";

// Routes (hash-based, so they work offline and need no server config):
//   #/            workout list
//   #/w/:id       workout, list view
//   #/w/:id/:n    workout, focus view, page n (1-based)

const app = document.getElementById("app");
const byId = Object.fromEntries(WORKOUTS.map((w) => [w.id, w]));
const lastStep = {}; // workout id -> last focus page index, so toggling views keeps your place
let fromHome = false;

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const icon = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
};

// Focus pages: a warm-up section is one page; every other exercise gets its own page.
function pagesOf(w) {
  if (w._pages) return w._pages;
  const pages = [];
  for (const s of w.sections) {
    if (s.kind === "warmup") {
      s.items.forEach((it) => (it._page = pages.length));
      pages.push({ type: "warmup", section: s });
    } else {
      for (const it of s.items) {
        it._page = pages.length;
        pages.push({ type: "ex", item: it, section: s });
      }
    }
  }
  return (w._pages = pages);
}

const list = (items, cls) =>
  items && items.length ? `<ul class="${cls}">${items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : "";

const meta = (it) => [it.rir && `RIR ${it.rir}`, it.rest && `Rest ${it.rest}`].filter(Boolean).join(" · ");

function renderHome() {
  const card = (w) => {
    const cls = w.letter ? (w.group === "main" ? "letter" : "letter alt") : "letter blank";
    return `<a class="card" href="#/w/${w.id}" data-home>
      <span class="${cls}">${esc(w.letter || "·")}</span>
      <div><h2>${esc(w.name)}</h2><p>${esc(w.subtitle)}</p><p>${esc(w.duration)}</p></div>
    </a>`;
  };
  const main = WORKOUTS.filter((w) => w.group === "main");
  const other = WORKOUTS.filter((w) => w.group !== "main");
  app.innerHTML = `
    <h1 class="page-title">Workouts</h1>
    <div class="cards" style="margin-top:20px">${main.map(card).join("")}</div>
    ${other.length ? `<h2 class="eyebrow">Other</h2><div class="cards">${other.map(card).join("")}</div>` : ""}`;
  document.title = "Workouts";
}

function bar(w, mode) {
  return `<div class="bar">
    <button class="back" data-act="home">${icon.back}Workouts</button>
    <div class="toggle" role="group" aria-label="View">
      <button data-act="list" aria-pressed="${mode === "list"}">List</button>
      <button data-act="focus" aria-pressed="${mode === "focus"}">Focus</button>
    </div>
  </div>`;
}

function renderList(w) {
  pagesOf(w);
  const row = (it) => `<button class="row${it.label ? "" : " nolabel"}" data-page="${it._page}">
      ${it.label ? `<span class="label">${esc(it.label)}</span>` : ""}
      <span class="name">${esc(it.name)}</span>
      <span class="sets">${esc(it.sets)}</span>
      ${meta(it) ? `<span class="meta">${esc(meta(it))}</span>` : ""}
    </button>`;
  app.innerHTML = `${bar(w, "list")}
    <h1 class="page-title">${esc(w.letter ? `${w.letter} · ${w.name}` : w.name)}</h1>
    <p class="workout-sub">${esc(w.subtitle)} · ${esc(w.duration)}</p>
    ${w.sections
      .map((s) => `<h2 class="eyebrow">${esc(s.title)}</h2><div class="rows">${s.items.map(row).join("")}</div>`)
      .join("")}
    ${w.notes ? `<h2 class="eyebrow">Notes</h2>${list(w.notes, "notes")}` : ""}`;
}

function renderFocus(w, n) {
  const pages = pagesOf(w);
  const p = pages[n];
  let body;
  if (p.type === "warmup") {
    body = `<p class="step"><b>${n + 1}</b> / ${pages.length}</p>
      <h1 class="ex-name">${esc(p.section.title)}</h1>
      <ul class="wu">${p.section.items
        .map(
          (it) => `<li>
          <div class="head"><h3>${esc(it.name)}</h3><span class="sets">${esc(it.sets)}</span></div>
          ${it.detail ? `<p class="detail">${esc(it.detail)}</p>` : ""}
          ${list(it.cues, "cues")}${list(it.notes, "notes")}
        </li>`
        )
        .join("")}</ul>`;
  } else {
    const it = p.item;
    const stats = [
      ["Sets × reps", it.sets],
      ["RIR", it.rir],
      ["Rest", it.rest],
    ].filter((s) => s[1]);
    body = `<p class="step"><b>${n + 1}</b> / ${pages.length} · ${esc(p.section.title)}${it.label ? ` · ${esc(it.label)}` : ""}</p>
      <h1 class="ex-name">${esc(it.name)}</h1>
      ${it.detail ? `<p class="ex-detail">${esc(it.detail)}</p>` : ""}
      <dl class="stats">${stats
        .map(([k, v]) => `<div class="stat${v.length > 14 ? " wide" : ""}"><dt>${k}</dt><dd>${esc(v)}</dd></div>`)
        .join("")}</dl>
      ${it.cues ? `<h2 class="eyebrow">Form cues</h2>${list(it.cues, "cues")}` : ""}
      ${it.notes ? `<h2 class="eyebrow">Notes</h2>${list(it.notes, "notes")}` : ""}`;
  }
  app.innerHTML = `${bar(w, "focus")}
    <section class="focus">${body}</section>
    <button class="arrow prev" data-act="prev" aria-label="Previous" ${n === 0 ? "disabled" : ""}>${icon.back}</button>
    <button class="arrow next" data-act="next" aria-label="Next" ${n === pages.length - 1 ? "disabled" : ""}>${icon.next}</button>`;
}

function parse() {
  const [, w, id, n] = location.hash.split("/");
  if (w !== "w" || !byId[id]) return { view: "home" };
  if (n === undefined) return { view: "list", w: byId[id] };
  const max = pagesOf(byId[id]).length - 1;
  return { view: "focus", w: byId[id], n: Math.min(max, Math.max(0, (parseInt(n, 10) || 1) - 1)) };
}

function render() {
  const r = parse();
  const prev = app.dataset.view;
  app.dataset.view = r.view;
  if (r.view === "home") renderHome();
  else {
    document.title = r.w.letter ? `${r.w.letter} · ${r.w.name}` : r.w.name;
    if (r.view === "list") renderList(r.w);
    else {
      lastStep[r.w.id] = r.n;
      renderFocus(r.w, r.n);
    }
  }
  // Coming back to the list from focus: put the current exercise in view.
  const cur = r.view === "list" && prev === "focus" && app.querySelector(`.row[data-page="${lastStep[r.w.id] ?? 0}"]`);
  if (cur) cur.scrollIntoView({ block: "center" });
  else scrollTo(0, 0);
}

const go = (hash) => location.replace(hash);

app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act],[data-page],[data-home]");
  if (!el) return;
  if (el.hasAttribute("data-home")) {
    // Open the workout in whichever view was used last.
    fromHome = true;
    const id = el.getAttribute("href").split("/")[2];
    if (localStorage.getItem("view") === "focus") {
      e.preventDefault();
      location.hash = `#/w/${id}/${(lastStep[id] ?? 0) + 1}`;
    }
    return;
  }
  const r = parse();
  if (el.dataset.page !== undefined) {
    localStorage.setItem("view", "focus");
    return go(`#/w/${r.w.id}/${+el.dataset.page + 1}`);
  }
  switch (el.dataset.act) {
    case "home":
      if (fromHome) history.back();
      else go("#/");
      fromHome = false;
      break;
    case "list":
      localStorage.setItem("view", "list");
      go(`#/w/${r.w.id}`);
      break;
    case "focus":
      localStorage.setItem("view", "focus");
      go(`#/w/${r.w.id}/${(lastStep[r.w.id] ?? 0) + 1}`);
      break;
    case "prev":
      go(`#/w/${r.w.id}/${r.n}`);
      break;
    case "next":
      go(`#/w/${r.w.id}/${r.n + 2}`);
      break;
  }
});

document.addEventListener("keydown", (e) => {
  const r = parse();
  if (r.view !== "focus" || e.metaKey || e.ctrlKey || e.altKey) return;
  const max = pagesOf(r.w).length;
  if (e.key === "ArrowLeft" && r.n > 0) go(`#/w/${r.w.id}/${r.n}`);
  if (e.key === "ArrowRight" && r.n < max - 1) go(`#/w/${r.w.id}/${r.n + 2}`);
});

addEventListener("hashchange", render);
render();

// DEV is replaced at build time; the dev server runs without the service worker so edits show up on reload.
if (!DEV && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
if (DEV) navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
