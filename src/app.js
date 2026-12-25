import { WORKOUTS, homeHTML, measureHTML, workoutHTML } from "./views.js";

// Routes (hash-based, so they work offline with no server config):
//   #/            workout list
//   #/w/:id       workout, list view
//   #/w/:id/:n    workout, focus view, page n (1-based)
//
// Opening a workout renders all of it (list + every focus page) once. Switching exercises or views
// only flips `hidden` on two elements and rewrites the URL in place (no hashchange round trip,
// no re-render), all synchronously inside the click handler.

const app = document.getElementById("app");
const themeColor = document.querySelector('meta[name="theme-color"]');
const byId = Object.fromEntries(WORKOUTS.map((w) => [w.id, w]));
const lastStep = {}; // workout id -> last focus page, so switching views keeps your place

let cur = null; // { w, list, pages, prev, next, mode, n }
let sawHome = false; // whether the home screen is behind us in history, for the back button

function parse() {
  const [, w, id, n] = location.hash.split("/");
  if (w !== "w" || !byId[id]) return null;
  return { w: byId[id], n: n === undefined ? null : Math.max(0, (parseInt(n, 10) || 1) - 1) };
}

function route() {
  const r = parse();
  if (!r) {
    cur = null;
    sawHome = true;
    delete app.dataset.mode;
    app.innerHTML = homeHTML(VERSION);
    document.title = "Workouts";
    themeColor.content = "#a14f35"; // match the home screen's top bar
    return;
  }
  if (!cur || cur.w !== r.w) {
    app.innerHTML = workoutHTML(r.w);
    document.title = r.w.name;
    themeColor.content = "#eceff4";
    cur = {
      w: r.w,
      list: app.querySelector(".list"),
      pages: [...app.querySelectorAll(".page")],
      prev: app.querySelector('[data-act="prev"]'),
      next: app.querySelector('[data-act="next"]'),
      mode: null,
      n: 0,
    };
  }
  // A bare workout link opens in whichever view was used last.
  if (r.n === null && cur.mode === null && localStorage.getItem("view") === "focus") r.n = lastStep[r.w.id] ?? 0;
  show(r.n === null ? "list" : "focus", r.n ?? lastStep[r.w.id] ?? 0);
}

function show(mode, n) {
  const c = cur;
  n = Number.isFinite(n) ? Math.min(Math.max(n, 0), c.pages.length - 1) : 0;
  if (c.mode === "focus") c.pages[c.n].hidden = true;
  c.list.hidden = mode !== "list";
  app.dataset.mode = mode;
  if (mode === "focus") {
    scale();
    c.pages[n].hidden = false;
    if (c.pages[n].classList.contains("wu-page")) fit(c.pages[n]);
    c.prev.disabled = n === 0;
    c.next.disabled = n === c.pages.length - 1;
    lastStep[c.w.id] = n;
  }
  const fromFocus = c.mode === "focus";
  c.mode = mode;
  c.n = n;
  const hash = mode === "list" ? `#/w/${c.w.id}` : `#/w/${c.w.id}/${n + 1}`;
  if (location.hash !== hash) history.replaceState(null, "", hash);
  if (mode === "list" && fromFocus) c.list.querySelector(`.row[data-page="${n}"]`)?.scrollIntoView({ block: "center" });
  else scrollTo(0, 0);
}

// Text size. All exercise pages, across every workout, share one scale: the largest at which every
// one of them fits above the bar without scrolling. It's measured once per screen size by laying
// them all out off-screen. Page height uses the smallest viewport height (svh), so the browser's
// address bar showing or hiding doesn't change it.
let scaleKey = "";
function scale() {
  const box = document.createElement("div");
  box.className = "measure";
  box.innerHTML = '<section class="page"></section>';
  app.append(box);
  const key = `${box.clientWidth}x${box.firstChild.clientHeight}`;
  if (key === scaleKey) return box.remove();
  scaleKey = key;
  box.innerHTML = measureHTML();
  const pages = [...box.children];
  const fits = (s) => {
    box.style.fontSize = `${s}em`;
    return pages.every((p) => p.scrollHeight <= p.clientHeight + 1);
  };
  let s = 1;
  if (!fits(1)) {
    let lo = 0.6, hi = 1;
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    s = Math.floor(lo * 100) / 100;
  }
  box.remove();
  document.documentElement.style.setProperty("--fs", s);
  for (const p of app.querySelectorAll(".wu-page")) delete p.dataset.fit;
}

// The warm-up page has its own layout and is seen once a session, so it scales on its own.
function fit(page) {
  if (page.dataset.fit) return;
  let s = 1;
  page.style.fontSize = "";
  while (page.scrollHeight > page.clientHeight + 1 && s > 0.6) {
    s -= 0.04;
    page.style.fontSize = `${s}em`;
  }
  page.dataset.fit = "1";
}

addEventListener("resize", () => {
  if (!cur || cur.mode !== "focus") return;
  scale();
  const p = cur.pages[cur.n];
  if (p.classList.contains("wu-page")) fit(p);
});

function act(name) {
  const c = cur;
  if (!c) return;
  if (name === "back") {
    if (sawHome) history.back();
    else location.replace("#/");
  } else if (name === "prev") show("focus", c.n - 1);
  else if (name === "next") show("focus", c.n + 1);
  else if (name === "toggle") {
    const mode = c.mode === "list" ? "focus" : "list";
    localStorage.setItem("view", mode);
    show(mode, c.n);
  }
}

app.addEventListener("click", (e) => {
  const b = e.target.closest(".bar button");
  if (b) return b.disabled || act(b.dataset.act);
  const row = e.target.closest(".row");
  if (row) {
    localStorage.setItem("view", "focus");
    show("focus", +row.dataset.page);
  }
});

document.addEventListener("keydown", (e) => {
  if (!cur || cur.mode !== "focus" || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "ArrowLeft") act("prev");
  if (e.key === "ArrowRight") act("next");
});

addEventListener("hashchange", route);
route();

// DEV and VERSION are replaced at build time; the dev server runs without the service worker so edits show up on reload.
if (!DEV && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
if (DEV) navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
