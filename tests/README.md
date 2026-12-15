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

`tools/build.mjs` builds from `index.html` and `modules/loader.js`: the scripts index.html loads itself (config, dom, vehicles, loader) become `boot.<hash>.js`, the `SCRIPTS` list of the loader becomes `game.<hash>.js`, and the map JSON files get content hashes (`world15.<hash>.json`). The loader inside `dist/` is patched to point at the hashed files, so the source list in `modules/loader.js` stays the single place to add or reorder scripts. Scripts stay classic (non-module) and are only concatenated and minified, so the shared global scope is unchanged. `vercel.json` marks hashed files immutable. Known failing test: `vyshka night squad` (11 instead of 12) predates the build work.

`tests/golden.json` is recorded on the CI runner (GitHub Actions `ubuntu-latest`, Playwright Chromium from `npx playwright install --with-deps chromium`), because canvas text and anti-aliasing differ between machines: other machines may get other hashes for the same picture. To re-baseline after a change that is meant to alter the picture, push it, copy the five hashes that the "Pixel golden test on source" step prints into `tests/golden.json`, and push again. On your own machine, compare before and after with `node tests/golden.js --write` on the base and a plain run on the change.
