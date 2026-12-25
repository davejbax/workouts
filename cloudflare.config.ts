import { defineConfig } from "cf/config";

// Assets-only Worker: no entrypoint. `npm run deploy` builds dist/ and runs `cf deploy dist`.
export default defineConfig({
  worker: {
    name: "workout",
    compatibilityDate: "2026-12-25",
    assets: {
      // Hash routing, so there's only ever one page; unknown paths get the app shell.
      notFoundHandling: "single-page-application",
    },
    domains: ["workout.pie.boats"],
    workersDev: false,
  },
});
