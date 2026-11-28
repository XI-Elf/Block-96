# Headless tests

Run these commands from the repository root with Node.js:

```sh
node tests/behavior.test.js
node tests/gangs.test.js
node tests/extras.test.js
```

The harness locates the game files relative to `tests/harness.js`, so `B96_ROOT` is normally unnecessary. To load a different checkout, set `B96_ROOT` to its path, either absolute or relative to the current working directory:

```sh
B96_ROOT=/path/to/Block-96 node tests/behavior.test.js
B96_ROOT=. node tests/behavior.test.js
```

Each test builds a full city and can take time. Test failures remain visible in the final summary and exit status.

## Build and CI

```sh
npm ci
npm test                 # unit and behaviour tests
npm run build            # dist/: index.html + data.<hash>.js + game.<hash>.js + source maps + assets
npm run test:golden      # pixel check of the source tree (needs Playwright Chromium)
npm run test:golden:dist # the same pixel check on dist/ (run npm run build first)
```

`tools/build.mjs` reads the `<script src>` list of `index.html`, so new or renamed scripts need no build change. Files named `world15.js`, `road_network.js`, `modules/bridges-data.js` or under `data/` go to the `data` bundle, everything else to `game`. Scripts stay classic (non-module) and are only concatenated and minified, so the shared global scope is unchanged. Bundle names carry a content hash and `vercel.json` marks them immutable. Known failing test: `vyshka night squad` (11 instead of 12) predates the build work.
