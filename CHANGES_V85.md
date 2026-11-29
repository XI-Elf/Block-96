# v85 - audit follow-up (integration release)

No gameplay, balance or isometry changes. Pixel golden hashes are identical to v84.

- **Saves** (`modules/save.js`): unknown items/weapons/attachments go to `_unknown` and return when the id reappears; `.premigrate` is never overwritten (previous copy rotates to `.premigrate.1`); writes check `meta.rev` against storage, a conflicting write from another tab is rejected and kept in `<key>.conflict`; `WL_SAVE.watch` listens to the `storage` event. save-dom tests 57.
- **Map data out of JS**: `world15.js` became `world15.json`; `modules/loader.js` shows a loading screen, fetches data in parallel, then injects scripts. Needs http(s), not file://.
- **Split**: `sim.js` and `game.js` are entry points; code lives in `sim/*.js` and `client/*.js` (see `docs/MODULES.md`, `tests/modules-layout.test.js`).
- **Build and CI**: `npm run build` produces a minified, content-hashed `dist/`; `npm test`, `.github/workflows/ci.yml`, `vercel.json`.
- **Tests**: tick-budget test uses the median of 5 runs; `tests/golden.js` pixel check; README/plan status updated; `.gitignore` covers `.orig/.bak`.
- Known: gangs "Vyshka" 11 instead of 12 (group limit 3), unchanged. Residential door entries (P2) not yet changed.

## v85.1 - residential door entrances (audit P2)
`sim/genworld.js` `frontClear` also considers buildings placed after the door (`laterHit`), so 8 houses (198, 539, 626, 669, 1169, 1316, 1339, 1593) now get a reachable door; passability exceptions 50 -> 42. This changes the picture in 3 of 5 golden scenes (door side of those houses), so `tests/golden.json` was re-baselined: night-run, day-street, dusk-walk.
v85.2: the door side choice also prefers a side with at least 4 m of free space (if it is not more than 3 m farther from the road), checking all buildings through the grid, so doors do not face neighbours' walls. Golden re-baselined again (night-run, day-street changed).
