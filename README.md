# still·point

[![CI](https://github.com/uda-eth/stillpoint/actions/workflows/ci.yml/badge.svg)](https://github.com/uda-eth/stillpoint/actions/workflows/ci.yml)

**A box-breathing focus coach. Four sides, four counts, one quiet mind.**

The box is the interface: a vermilion dot traces the square's perimeter,
one edge per phase — up for the inhale, across for the hold, down for the
exhale, back for the bottom hold — while the square swells gently with
your lungs. No account, no network, no notifications. Open it, breathe,
close it.

## Patterns

- **Box** — 4 · 4 · 4 · 4, the Navy-SEAL classic for steadying focus
- **4-7-8** — inhale 4, hold 7, exhale 8, for unwinding
- **Coherent** — 5.5 in, 5.5 out, for balance

Sessions of 1, 3, or 5 minutes. Sits of 30 seconds or more count toward a
daily streak, kept in `localStorage` — your data never leaves the device.

## Run it

It's a static page — serve the folder any way you like:

```sh
npx serve .          # or python3 -m http.server
```

Installable as a PWA (service worker caches everything; works fully
offline after first load). Honors light/dark mode and reduced motion.

## Develop

```sh
npm test             # node:test over the pure logic in app.js
node stillpoint-journeys/run.mjs        # full user-journey proof (real Chrome)
node stillpoint-journeys/viewports.mjs  # 5-viewport layout sweep
```

`app.js` is both the browser module and the test target: pure logic
(patterns, phase math, streaks, storage) is exported at the top; DOM
wiring only runs when a `document` exists. Zero dependencies.

The `stillpoint-journeys/` folder is a committed proof pack — journey
assertions, screenshots, and a human-readable REPORT.md proving the core
promises (phases advance, sits record, streaks persist, short sits don't
inflate) in a real browser at phone size.

## License

MIT
