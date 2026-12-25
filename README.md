# Workouts

A small offline-first PWA for my workout plan, served from Cloudflare Workers static assets at
https://workout.pie.boats.

No framework, no runtime dependencies. The first load is about 18 KB over the network, font included.

## Setup

Tooling is pinned with [mise](https://mise.jdx.dev): Node, pnpm, and uv (the build runs fontTools through `uvx`):

```sh
mise install
pnpm install
```

## Commands

- `pnpm dev`: dev build on http://localhost:8787. Rebuilds on change, with the service worker off.
- `pnpm preview`: production build on :8787 with the service worker on, for testing offline.
- `pnpm build`: production build into `dist/`.
- `pnpm deploy`: build, then `cf deploy dist` (needs `cf auth login` first).
- `pnpm icons`: regenerate the app icons in `src/`.

## Layout

- `src/data.js` holds the workouts. Edit this to change the plan.
- `src/views.js` builds the HTML. `src/app.js` handles the DOM and routing: hash routes `#/`,
  `#/w/:id` (list view) and `#/w/:id/:n` (focus view). Opening a workout renders every page once, and
  switching only toggles `hidden`. Focus pages shrink their text until they fit the screen.
- `src/app.css` holds the styles. The palette is Nord.
- `src/sw.js` is the service worker. It precaches everything and serves cache-first. The build
  fills in the asset list and a content-hash cache name, so every deploy updates installed copies.
- `build.mjs` bundles and minifies with esbuild, inlines the CSS, and subsets the font. It prints
  raw and Brotli sizes, plus the first-load total.
- `scripts/glyphs.mjs` runs `views.js` for every screen to collect every character and every
  adjacent character pair the app can display.
- `scripts/font.py` (fontTools) subsets the font to those characters, limits the weight axis to
  400–650, and keeps kerning only for those pairs. Rendering is identical to the full kern table, at
  about 40% of the size.
- `cloudflare.config.ts` is the cf CLI config: an assets-only Worker on the custom domain.

The font is Bricolage Grotesque (SIL OFL, see `src/fonts/OFL.txt`).
