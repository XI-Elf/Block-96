# Map data moved out of JS

- `world15.js` (1.06 MB) removed; its object is now `world15.json`. `road_network.js` keeps only the logic; its data is the existing canonical `road_network.json`.
- `modules/loader.js` shows a loading screen, fetches both JSON files in parallel, injects the remaining scripts in order (`?v=<BUILD>` on every URL), then sets `window.B96_READY` and fires `b96:ready`.
- `tests/harness.js` loads the same JSON; `tests/data.test.js` checks structure; `tests/golden.js` and `tests/profile-browser.js` wait for `B96_READY`.
- Identity check (seed 12345, hour 12): sha256 of the world after bridge/road patches, road districts, generated map and enemy spawns are identical to v84; `node tests/golden.js` 5/5 pixel-identical.
- Not done: per-district lazy loading (sim.js genWorld builds all 16 districts at once); binary format (the host's brotli already shrinks the JSON).
