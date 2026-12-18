# Block-96

A single-player, first-person extraction game that runs in a browser (plain JavaScript; WebGL through a vendored three.js for the view, canvas for the overlay; it runs from the sources, and an optional build makes a minified bundle). Since v86 the game is played from the character's eyes; the older isometric view stays available with `?view=iso` (see `CHANGES_V86.md`).
You raid a large Ukrainian city in 2003, seven years after a catastrophe sealed it off: panel-block districts, gangs, a dark and snowy night, scavenging, cars, and a shelter with a permanent stash.

See [v87](CHANGES_V87.md) for the fantasy peoples, territorial campaign, illustrated rendering, audio and first-person checks. Historical benchmark tables below refer to the versions named in each section.
Rules that every contributor, human or AI, must follow are in [Project rules](#project-rules-mandatory) and in [AGENTS.md](AGENTS.md).

## Run it

Serve the folder over http(s), for example `python3 -m http.server 8765` in the repository root, and open `http://localhost:8765/`. Running from the sources needs no build and no dependency. Map data (`world15.json`, `road_network.json`) is fetched asynchronously by `modules/loader.js` behind a loading screen, so opening `index.html` via `file://` no longer works (browsers block local `fetch`). The loader also holds the ordered script list and the `?v=` cache-busting build tag (bump `BUILD` each release).
Node.js 22 is used for the headless tests, the build and CI. The public site (`block96-js.vercel.app`) serves the built `dist/` bundle; see [Build, CI and deploy](#build-ci-and-deploy). Platform priority: desktop browser first, phone later.

## The game in one page

- **Setting.** Ukrainian city, 2003, after a catastrophe in 1996. Panel blocks and the real look of the early 2000s, neon only as rare accents. External exits are sealed; checkpoints inside the city belong to the Administration. The map is about 2918 x 1946 m with 16 districts, 7 bridges, about 1837 buildings and about 7.7k containers.
- **Loop.** Shelter (a separate small location with a stash, a shop and a character terminal) -> pick a gang -> raid -> loot -> leave through an evacuation point, or die.
- **Raid start.** Every raid starts at 00:00, at night, with all gangs on the street.
- **Death.** You lose only what you carried into the raid. The shelter stash is permanent. Level and stats stay.
- **Gangs.** Before each raid you choose one of 8 gangs or "no gang". The choice sets your spawn district, outfit, starter kit and who is hostile (see [Hostility](#hostility)).
- **Day and night.** Day is 10:00-16:00, the rest is night (with dusk and dawn blending). By day civilians walk the streets; in the evening and at night they go home, and mobs have homes too. Dogs have no home and are only out at night. Night is much denser than day and is meant to be dangerous from level 1.
- **Combat.** Firearms first (pistol, shotgun, rifle), melee with the butt (V). Friendly fire is on. Doors and windows break under fire and make noise. Light comes from street lamps; the player sees in a 120-degree cone, mobs see 16 m.
- **Vehicles.** Physical cars built from primitives: drive, shoot, explode, break in, loot, fuel. Controls are relative to the car's nose.
- **Buildings.** Houses and blocks have procedural interiors (first floor only in this build), doors, locks, loot. Locked doors and garage gates can be forced by holding E (noisy).
- **Wall writing (v85.3).** Every third residential house carries one street writing (Ukrainian, English or Interslavic in Cyrillic; 170 phrases, 14 text styles, local OFL fonts). The player can write on a house wall too (G); tags are stored in `save.tags`.
- **Progression.** Stats (strength, agility, perception, endurance) and skills (shooting, scavenging, medicine); points are spent only in the safe zone. Weapon skill grows from use.

### Controls

Mouse look (click the game to capture the mouse, Esc releases it) | W A S D move relative to the view (screen-relative in `?view=iso`) | LMB fire at the crosshair | RMB hold to zoom in (look further in `?view=iso`) | R reload (shotgun and sawn-off load one shell at a time; firing interrupts) | 1 2 3 weapons | E search, interact, hold to force a locked door or gate | V butt strike | Shift sprint | Q adrenaline | Tab inventory | C character | M city map | Shift+M sound | H help | G write on a house wall (Enter to write, `/` separates lines) | Esc close panels. Touch controls exist as two sticks.
Car: W throttle, S brake then reverse, A/D steer relative to the car's nose, F enter/leave. On foot, F toggles the flashlight (when no car is within reach).

### Hostility

- Your own gang does not attack you. Four hits on your own people turn the whole gang against you.
- "No gang": everyone is hostile.
- Administration police and Trade Coalition guards stay neutral until order is broken (weapon raised, shooting in their district, attacking them or civilians). Then they act, and a wanted state lasts 600 game seconds.
- Dogs are hostile to everyone. Civilians are neutral.
- **Gang relations today:** members of one gang do not attack each other, and the owners of a district defend it against raiders of other gangs. `behavior/extras.js` contains gang-versus-gang fights from earlier work.
- **Territory model (owner decision, 11 Dec 2026, replaces the 27 Nov 2026 ban):** territory capture and a persistent gang-strength model are now allowed as a planned direction, see `docs/TERRITORY_MODEL_PLAN.md`. The city now tracks district control, reserves and supplies between raids. Look at M for control and faction resources. Patrols and remote raids draw on existing squads. Every five seconds living forces contest the twelve mutable districts. The player counts as six fighters for their chosen gang unless it has turned hostile. A held district produces three supplies per game hour. A recruit costs two. Extracting after searching containers generates up to six supplies for the gang without consuming stash items.

## Repository map

| Path | What it is |
|---|---|
| `index.html` | Page, screens, help text. Loads the scripts in a fixed order (below). |
| `config.js` | Game data: weapons, items, loot tables, stats, save key, world scale. |
| `world15.json`, `road_network.js/.json` | Generated city data (roads, water, parks, districts, building footprints, bridges), loaded as JSON by `modules/loader.js`. Generated from the owner's map; do not hand-edit. |
| `sim.js`, `sim/*.js` | Deterministic simulation, split into parts (core, map and world generation, entities, combat, cars, player, built-in enemies); `sim.js` is the entry (`step`, `WL_SIM`). No DOM. See `docs/MODULES.md`. |
| `nav.js` | Navigation grid and A* for mobs. |
| `enemies.js`, `behavior/factions.js`, `behavior/extras.js` | Mob and NPC behaviour (scripted state machines, not neural networks), faction matrix, spawn tables, night pressure, extras (tripwires, shields, smoke, door locks, gang fights). |
| `player.js`, `hud.js`, `feel.js`, `threat.js` | Player step, HUD, game feel, threat indicators. |
| `game.js`, `client/*.js` | Client, split into parts (state, ground, input, events, fog, lights, overlays, drawing, render, HUD, raid flow, wall writing); `game.js` is the entry (main loop). See `docs/MODULES.md`. |
| `client/fp-world.js`, `client/fp.js`, `vendor/three.min.js` | First-person view (v86): 3D world from the simulation state (chunks, ground tiles, doors, containers, actors, cars, effects, wall writing), eye camera, lights, weapon in hand, screen overlay. three.js r159, MIT (`vendor/three.LICENSE.txt`). |
| `modules/loader.js` | Loading screen, parallel fetch of the JSON data, ordered injection of the game scripts (`SCRIPTS`), `BUILD` cache-busting tag. |
| `modules/save.js` | Versioned save format, migrations, backups (`WL_SAVE`). |
| `modules/dom.js` | Escaping HTML templates (`WL_DOM`). The only allowed way to put data into the DOM. |
| `modules/interiors_sim.js`, `modules/interiors.js` | Building interiors, doors, locks, forced entry (simulation and drawing). |
| `modules/vehicles-phys.js`, `vehicles-draw.js`, `vehicle-view.js` | Cars. |
| `modules/bridges.js`, `bridges-data.js` | Bridge geometry and drawing. |
| `modules/characters.js`, `graffiti.js`, `audio.js`, `vision.js`, `start.js`, `map.js`, `shop.js` | Procedural character rig, generated wall writing, procedural sound, field of view, gang/start screen, full-screen city map, shop. |
| `assets/` | Textures (`*.png`, tiles and facades) and local fonts (`fonts/`, with licence texts). |
| `tools/build.mjs`, `vercel.json`, `.github/workflows/ci.yml` | Bundle build, Vercel settings, CI (see [Build, CI and deploy](#build-ci-and-deploy)). |
| `tests/` | Headless tests, pixel golden test and profiling scripts (see [Tests](#tests)). |
| `docs/` | `BLOCK96_DEVELOPMENT_PLAN.md` (roadmap v74-v80 and Visual V2), `handoff/` (context, audit, profiling, visual style). |
| `CHANGES_V*.md` | What changed in each release. Newest: v87 city campaign and first-person presentation (`CHANGES_V87.md`). |

Script loading: `index.html` loads `config.js`, `dom.js`, the vehicle modules and `modules/loader.js`; the loader then fetches the map JSON and injects the remaining scripts in the order of its `SCRIPTS` array. A new module must be added to `SCRIPTS` (and to `SIM_PARTS` in `tests/harness.js` if it is part of the simulation).
Optional modules (`vision`, `behavior/extras`, `audio` and others) attach to `window` objects (`WL_*`); `sim.step` uses a module's function when it exists and the built-in one otherwise.

### Architecture rules

- The simulation (`sim.js`, `enemies.js`, `player.js`, `behavior/*`) is deterministic: seeded random only, no `Math.random`, no DOM, all state in the world object `s`. Commands go in, events come out.
- Rendering (v86, owner task of 13 Dec 2026): first person in WebGL (`client/fp-world.js`, `client/fp.js`, three.js r159 in `vendor/`); scene units are metres, scene X = world x, scene Z = world y, Y up. The 2D canvas `#game` above it carries the overlay (crosshair, prompts, labels). The 2D isometric 3/4 projection (camera about 28 m) is kept as the fallback (`?view=iso`, or no WebGL). Do not change the projection, camera or coordinates without an explicit task.
- Scale anchor: the character is 1.8 m and everything uses real proportions. 10 world px = 1 m.
- Shared files (`config.js`, `sim.js`, `game.js`, `modules/loader.js`) are edited by one person or thread at a time; the parts in `sim/` and `client/` are separate files (see `docs/MODULES.md`). New data goes in new keys; existing keys are not renamed.
- Unit of work is one small, verifiable change with tests. Do not weaken a test to make it pass.

## Saves

`modules/save.js` owns the format. The localStorage key stays `wastland.save.v1` (a historical name; changing it would wipe players' saves).
- Current format is `v: 2`. Migrations are step by step (`MIGRATIONS[n]` turns vN into vN+1). A v1 save loads, is normalised and is written as v2 on the next save.
- Unknown item and weapon ids are never deleted: they are parked in `save._unknown` (hidden from the UI, capped at 256 entries) and return to the stash when the id exists in the config again. Only malformed entries are dropped. The untouched original is kept under `<key>.premigrate`; a different earlier copy rotates to `<key>.premigrate.1`.
- Two tabs: `meta.rev` is compared with the stored revision before every write. On a mismatch the write is refused (`conflict`), the tab's own state is parked in `<key>.conflict`, and the other tab's save is left intact. `state.force = true` overwrites on purpose (the other version goes to `.bak`). `WL_SAVE.watch` reports writes from other tabs via the `storage` event.
- Every write first copies the previous valid save to `<key>.bak`, then reads the value back to verify it.
- An unreadable save is copied to `<key>.corrupt` and the `.bak` is tried. A save written by a newer build switches writing off.
- Storage failures show an in-game message instead of being swallowed.
- Optional field `tags` (player wall writings, at most 300) is ignored by older code.
- The stash survives death and evacuation (`WL_SAVE.applyRaid`, covered by `tests/save-dom.test.js`).

## Safe DOM and privacy

- Data never reaches `innerHTML` as a plain string. Use `WL_DOM`: `html` tagged templates escape every value, `setHtml(el, fragment)` is the only writer, `h(tag, attrs, ...kids)` builds elements. `tests/save-dom.test.js` fails on any other `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` and on any `http(s)` URL in `index.html`.
- Fonts are self-hosted (`assets/fonts/`, SIL OFL 1.1). The page makes no third-party requests, so no visitor IP leaves the origin. Do not add external fonts, CDNs, analytics or trackers.

## URL parameters (for control scenes and tests)

`?seed=N` fixes the world seed (and the snow flurries), `?at=x,y` places the player at that point (metres) at raid start (choose a free spot), `?hour=H` sets the start hour, `?off=pen,shell,light,limp` switches the v80 and v83 mechanics off (penetration, shell reload, flashlight, limp); `?fps=1` shows frame statistics. Without parameters nothing changes.

## Tests

Run from the repository root with Node.js. `B96_ROOT=<path>` loads a different checkout.

| Command | Checks | Last result (v85) |
|---|---|---|
| `node tests/behavior.test.js` | Behaviour rules, schedules, factions | 63/63 |
| `node tests/extras.test.js` | Extras, dense-night tick budget | 22/22 (the tick-budget check is timing-sensitive: it failed once when 11 test processes ran in parallel and must be re-run alone) |
| `node tests/gangs.test.js` | Gang start, hostility, night density | 142/142 |
| `node tests/save-dom.test.js` | Save layer, DOM safety, no external URLs | 57/57 |
| `node tests/perception.test.js` | Hearing, vision, sleeping mobs | 11/11 |
| `node tests/mechanics.test.js` | Penetration, wall classes, shell reload, flashlight, flags | 34 ok, 0 FAIL (the file prints no summary line) |
| `node tests/audio.test.js` | Procedural sound, reverb by room size | 11/11 |
| `node tests/stairs.test.js` | Closed stairwell message | 7/7 |
| `node tests/pry.test.js` | Forced entry of doors and gates | 13/13 |
| `node tests/graffiti.test.js` | Wall writing: share, one per house, no repeats nearby, languages | 14/14 |
| `node tests/districts-nav.test.js` | Routes between the 16 districts | 10/10 |
| `node tests/modules-layout.test.js`, `node tests/data.test.js` | Module list consistency, data files | not re-run for this README |
| `node tests/passability.test.js` (about 1.5 min) | 7 bridges, doors, routes; exception list in `tests/passability-exceptions.json` | not re-run for this README (47/47 at v85) |
| `node tests/stall.test.js` (about 1.5 min) | Agents that stop making progress | not re-run (2/2 at v85, informational) |
| `node tests/golden.js` | Pixel golden scenes of the isometric view (`?view=iso`; the first-person view has no pixel golden yet) (needs Playwright Chromium; `GOLDEN_SERVE=dist` checks the built bundle; `--write` re-baselines) | run by CI; red on `main` since v85 (all 5 scenes differ on the CI runner, likely renderer differences), not investigated |

`npm test` runs graffiti, behavior, gangs, extras and offroad (`tests/offroad.test.js`, v86.1: no container on the road or pavement). Results above were produced on 10 Dec 2026 on `main` (b7f7c1a), Node 22, headless. Run the passability test and the golden test before a release.
The former known failure (gangs "Vyshka night, hostile armed within 100 m >= 12, got 11") was fixed in PR #15 by narrowing the night-pressure spawn ring to 55-100 m; the group limit of 3 is unchanged and must not be raised.
Profiling: `node --expose-gc tests/profile-boot.js`, and `node tests/profile-browser.js` with a local server (`B96_CHROMIUM` selects a browser binary).

## Build, CI and deploy

- `npm ci`, then `npm run build` (`tools/build.mjs`, esbuild) writes `dist/`: `boot.<hash>.js`, `game.<hash>.js` (all game scripts concatenated, minified, with source maps), hashed `world15`/`road_network` JSON and `assets/`. Scripts stay classic (non-module). `npm run build:dev` skips minification.
- CI (`.github/workflows/ci.yml`, on pull requests and pushes to `main`): `npm test`, the build, then the pixel golden test on the sources and on the built bundle.
- `vercel.json` builds with `npm run build` and serves `dist/` (hashed files are cached as immutable; the page itself is revalidated). The public site is https://block96-js.vercel.app. A deploy happens only with the owner's permission (rule 11).
- Release checklist: bump `BUILD` in `modules/loader.js`, add a `CHANGES_Vnn.md`, re-baseline `tests/golden.json` if the picture changed on purpose, run the tests.

## Measured baseline (software rendering, not a phone)

Cloud container, 4 vCPU, Node 22, headless Chromium with software canvas. These numbers do **not** describe a phone or a GPU.
World generation 1.7-2.5 s; first tick 0.43-0.48 s; dense night simulation about 3.3 ms per tick (budget 6 ms); browser boot to first frame 1.2 s; frame interval P50 33 ms, P95 50 ms (software canvas); JS heap about 142 MiB; 0 console errors. Release targets (30 FPS on a weak device, 60 on a fast one) are goals. **Real-device FPS has not been measured.**

## Navigation and entrances (v77)

All 7 bridges are passable on foot and by sedan and truck in both directions (`sim.js` `bridgeCarve` clears the water mask under every deck). Entrance doors are 1.2 m wide (`ENTRY_W`). 42 entrances that still fail are listed with a category in `tests/passability-exceptions.json` (mostly houses in the roadless area east of the river); the test fails on any new failure and on any listed exception that starts passing. Details: `CHANGES_V77.md`, `CHANGES_V78.md`.

## Garages and forced entry (v79)

Every garage box has its own roll gate (1025 gates, about 27% locked). Locked exterior doors and gates can be forced: hold E next to them, 3 s for a door and 6 s for a gate (`WL_HOUSES_SIM.pryTick`). It makes noise every second (heard like a kicked-in door, 45 m) and is cancelled by releasing E or walking away. Shooting the lock still works.

## Mechanics added in v80 (flags in `config.js`, default ON)

`WL_CONFIG.FLAGS = { penetration, shellReload, flashlight }`. Details and numbers: `CHANGES_V80.md`.
- Penetration: player bullets pass thin walls (doors, interior partitions of private houses, wooden exterior walls) with reduced damage, at most 3 pierces. Load-bearing walls stop every weapon (v81): interior walls of panel blocks, civic buildings, industrial halls and garage dividers are concrete and 0.35 m thick; exterior brick/block/panel walls stop them too. Crates, cars and borders always stop. Mob guns do not pierce. See `CHANGES_V81.md`.
- Shotgun and sawn-off reload one shell at a time (0.5 s each), cancelled by firing.
- Flashlight (F): at night mobs notice the player from about 19 m instead of 12 m; no effect by day.
- Limp (v83): below 60% health a mob's speed falls linearly to 55% at 0 (`LIMP` in `config.js`).
- Known: the V1 reload counter runs twice as fast as the configured time; unchanged.

## Sound (v84)

`modules/audio.js` synthesises all new sounds (footsteps by surface, glass, doors) and adds a reverb that follows room volume; no sample files and no network. See `CHANGES_V84.md`.

## Not done yet (do not assume these exist)

- Upper floors, stairs and layers above and below ground inside buildings: deferred by the owner (v82). Only the first floor is playable and stairwells are closed ("blocked" message).
- Visual V2 (new materials, lighting, facades). Another contributor is doing it; a rejected draft is not merged. The control scenes and the licence register are in PR #10.
- Co-op (planned later, host is the player's PC) and phone support (planned after desktop).
- Territory capture and persistent gang strength (planned, not implemented: `docs/TERRITORY_MODEL_PLAN.md`). Gang-to-gang diplomacy is not planned.
- Level-of-detail for far mobs beyond the existing sleep radius (plan v79.2-v79.5): not needed so far, dense-night simulation is about 3 ms per tick; the open question is rendering on a phone.
- Paid exits and spawn protection (undecided).
- UI text is not localised to Ukrainian yet; whether and when to do it is an owner decision.
- A native-speaker check of the English and Interslavic wall-writing texts (machine-made translations).
- Real-device performance and thermal checks.

## Project rules (mandatory)

These come from the owner. If a task seems to conflict with one, stop and ask instead of working around it. When two sources disagree, the owner's explicit rule wins over older text and PDFs.

1. **Language of the repository.** Everything in GitHub (code comments, docs, commit messages, PRs, issues) is in English or Ukrainian only.
2. **The setting is Ukrainian.** Never draw the look or the story from any state other than Ukraine, and never label the style with regime-era terms (the exact banned words are kept in the owner's notes; if unsure, ask), anywhere: code, text, prompts, docs, commit messages. Game text is Ukrainian (wall writing also English and Interslavic). Describe the look with "panel blocks" and "early-2000s aesthetics". The year is 2003, so no anachronisms after 2003.
3. **Stash is permanent.** The shelter stash is kept after death and after evacuation. Only what the player carried into the raid can be lost.
4. **Group size.** A raid group (squad, street gang, night patrol) has at most 3 members.
5. **Buildings.** No building is taller than 5 floors; there are no 16-storey blocks. Buildings keep 5.2 m from the asphalt edge and never stand on a road or pavement.
6. **Map.** The owner's drawn map (export of the map editor, 2918 x 1946 m, 16 districts) is the basis of the city. Do not redraw districts, roads, scale or city size. Generated data files are not edited by hand. Map changes made in the game must be mirrored back to the owner's editor data, and drawn features are never overwritten.
7. **Do not change without an explicit task:** balance, factions, economy, population counts, camera and projection, controls, the game concept, the engine, existing assets, the save format (only compatible migrations).
8. **Do not trade quality for speed.** Do not cut population, territory, features or visibility to make the game faster. Optimise only with before and after measurements on the same seed, scenario and device (P50/P95/P99), and report measured results, not guesses. Node timings are not phone FPS.
9. **Determinism and safety.** No `Math.random` or DOM in the simulation; no raw `innerHTML`; no external network requests from the page; no new third-party assets without a licence entry (see PR #10 register).
10. **Territory model only by the plan** (see Hostility). Territory capture and gang strength are built only stage by stage from `docs/TERRITORY_MODEL_PLAN.md`, each stage as an explicit owner-approved task. Rules 4 and 7 still apply: squads stay at most 3, and balance, economy and population changes need that explicit task.
11. **Process.** Branch from the latest `main`; never push to `main`; open a pull request. Do not overwrite the owner's own commits (the owner also works through Codex). Do not publish a release, deploy to Vercel or push without the owner's permission. Run the relevant tests, report PASS, FAIL, SKIP and what was not run, and never claim success without a measurement. Stop at a checkpoint and wait for the owner's go-ahead before the next stage.
12. **Honesty.** Mark unverified statements as unverified. Do not describe planned features as implemented.

## Documents

- `docs/BLOCK96_DEVELOPMENT_PLAN.md` - roadmap v74-v80 and Visual V2.
- `docs/handoff/` - project context (`BLOCK96_CONTEXT.md`), audit of v73, optimisation and profiling notes, visual style, sources.
- `CHANGES_V69.md` ... `CHANGES_V85_3.md`, `LIGHTING_*`, `MATERIALS_V68.md`, `TERRAIN_V62_NOTES.md`, `OPTIMIZATION_V65.md` - history and design notes per release.
- `TEXTURES.md` - texture guide for other generation tools (no text inside textures; match the mean colours listed there).
- `tests/README.md` - how to run the tests.

## Licence

All rights reserved by the owner. No open-source licence is granted. Textures and the props sheet were generated by the owner with an image generator; the terms are recorded as owner-stated in the asset register (PR #10).
