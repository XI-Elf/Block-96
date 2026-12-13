# Module layout (v85)

`sim.js` and `game.js` used to be two single-closure files (114 KB and 160 KB). Each is now an entry file plus parts in `sim/` and `client/`. Behaviour, isometry and pixels are unchanged: `node tests/golden.js` gives the same five hashes before and after the split.

## How parts share code

Parts are plain classic scripts (no build step, works from `file://`). Each part is an IIFE that reads a registry object, `window.WL_SIM_INTERNAL` for the simulation and `window.WL_CLIENT_INTERNAL` for the client (`PART` inside a file):

- A part imports what it needs from earlier parts with one line at the top: `const { rnd, collide } = PART;`.
- A part exports its shared names in one `Object.assign(PART, { ... })` line at the bottom.
- Names defined in a *later* part are reached through a small forwarding wrapper at the top (`const damageCar = (...a) => PART.damageCar(...a);`) or through `PART.name`.
- In the client, variables that are reassigned and used by more than one part (`s`, `cam`, `W`, `H`, `mode`, `started`, ...) live on the shared state object `CS` (`CS.s`, `CS.cam`). Everything else stays a plain local.
- Load order is the `SCRIPTS` array in `modules/loader.js` and `SIM_PARTS` in `tests/harness.js` (`SIM_PARTS`). A part may only import from parts above it.

The simulation stays deterministic: the parts hold no state of their own. `sim/` parts contain no DOM and no `Math.random`.

## Simulation (`sim/`)

| File | Contents |
|---|---|
| `sim/core.js` | Simulation core: RNG, geometry, spatial grid, wall rays, collision, container helpers. |
| `sim/genmap.js` | Map generation helpers: town names, polygon helpers, zone lookup, genMap. |
| `sim/gencity.js` | City generation from the owner's map: genCity, bridge carving. |
| `sim/genworld.js` | World generation: genWorld (buildings, props, containers, doors), perimeter sealing. |
| `sim/entities.js` | World/player/enemy construction, stats, inventory, XP, loot. |
| `sim/combat.js` | Combat: shots, noise, damage, bullet stepping, wall materials and penetration. |
| `sim/cars.js` | Vehicles in the simulation: init, damage, explosions, driving, enter/exit. |
| `sim/player.js` | Player step and actions (use, pick up, interact). |
| `sim/enemies-builtin.js` | Built-in enemy step: navigation, cover, simple AI (replaced by enemies.js when loaded). |
| `sim.js` | Entry point, loaded last: `step`, the public `WL_SIM` API and the module hook points. |

## Client (`client/`)

| File | Contents |
|---|---|
| `client/state.js` | Client state: canvas, DOM helpers, save wiring, URL parameters, boot, resize. |
| `client/ground.js` | Ground and textures: building index, ground bake, texture/sprite loading, tiles, bridges. |
| `client/input.js` | Input: keyboard, mouse, touch, command reading, aiming. |
| `client/events.js` | Sound effects hookup, building hits, use action, sim event consumption. |
| `client/fog.js` | Fog of war, inside-building tracking, car effects, ground marks. |
| `client/lights.js` | Lamp and ambient light rendering. |
| `client/overlays.js` | World overlays: nodes, gates, points, compass, labels, kiosk signs. |
| `client/draw-buildings.js` | Projection helpers and building drawing (prisms, facades, decor, porches). |
| `client/draw-props.js` | Drawing of cars, walls, props and wires. |
| `client/draw-actors.js` | Drawing of actors, containers, shadows and interiors. |
| `client/render.js` | Frame render, search bar, aim line. |
| `client/fp-world.js` | First-person view, 3D world: geometry chunks from the collision cells, ground tiles (`bakeTile`), doors, containers, actors, cars, bullets and effects, markers, wall writing (`FP3`). |
| `client/fp.js` | First-person view: renderer, eye camera, lights, weapon in hand, screen overlay (`renderFP`); `client/render.js` hands the frame to it unless `?view=iso`. |
| `client/hud.js` | HUD, panels, interaction prompts, toast and found-item messages. |
| `client/raid.js` | Raid flow: finish raid, base, preparation, gang picker, launch. |
| `client/wallwrite.js` | Player wall writing: G next to a house wall opens a small dialog; data goes to `save.tags`, drawn by `modules/graffiti.js`. |
| `game.js` | Entry point, loaded last: step sounds, FPS meter, main loop, start-up and `WL_DEBUG`. |

## Who edits what

Before the split every change went through one owner of `game.js`/`sim.js`. Now a change to doors, cars, fog, HUD and so on lives in its own file, so different threads can work in parallel. Still one editor at a time per file; the entry files (`sim.js`, `game.js`) and the registry convention are shared.

## Adding or moving code

1. Put the code into the part that matches its job. Keep top-level names unique across all parts of one side (`sim/` or `client/`).
2. Use a name from an earlier part: add it to that part's import line. Use a name from a later part: prefer moving the code, otherwise add a forwarding wrapper.
3. Export a name from its part by adding it to the `Object.assign(PART, ...)` line.
4. A new part must be added to `SCRIPTS` in `modules/loader.js` (`tools/build.mjs` reads that list), to `SIM_PARTS` in `tests/harness.js` (simulation parts), and to this table. `node tests/modules-layout.test.js` checks that.
5. Run `node tests/golden.js` and the regression tests.

## Revert

`git revert` the split commit: the old single files return and `modules/loader.js` goes back to one script per entry.
