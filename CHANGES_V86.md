# v86 - first-person view

Owner task (13 Dec 2026): "rework the whole game into a first-person view". This is the explicit task that rule 7 asks for (camera, projection, controls, engine).

**What changed**
- The game is now played from the character's eyes. A new WebGL renderer (three.js r159, vendored in `vendor/three.min.js`, MIT, licence text in `vendor/three.LICENSE.txt`) draws the same simulation state in 3D. The simulation, AI, balance, saves and the map are unchanged: the client still sends a move vector and an aim point, now taken from the view.
- Controls on foot: mouse turns the head (click the game to capture the mouse, Esc releases it), W A S D move relative to the view, LMB fires where the crosshair is, RMB held zooms in (the old "look further"). Everything else (E, F, R, V, Q, 1-4, Tab, C, M, H, G) is unchanged. In a car the eye sits in the driver seat and turns with the car; the mouse still looks around. Touch: the left stick moves relative to the view, the right stick turns the head and fires when pushed to the edge.
- World in 3D (`client/fp-world.js`): buildings from the collision cells (exterior walls to full height, windows per floor with glass and lit windows at night, door lintels, doors that open and close, flat snowy roofs), interiors of the first floor (floors, partitions, ceilings, furniture), trees, street lamps (8 nearest light the street at night), poles, the perimeter fence, the ground tiles of the isometric renderer as textures, containers (highlighted when searchable), cars, people and dogs as low-poly figures with the outfit colours of `modules/characters.js`, corpses, bullets, muzzle flashes, smoke, fire, tripwires, snowfall, metro entrances, the evacuation gate, shelter points and wall writings (generated and player tags).
- Screen (`client/fp.js`): crosshair with spread, search / forced-entry progress around the crosshair, "[E] ..." prompts, car hints, labels over the gate, metro entrances, shelter points and kiosk signs, health bars and alert marks over enemies in line of sight, damage numbers, damage-direction arcs relative to the view, gate compass on the screen edge, clock, hurt vignette, the weapon in hand (pistol, shotgun, rifle) with bob, recoil and reload dip.
- Day and night: fog and light follow the hour; the night is dark with a short sight distance, the flashlight (F) is a cone light from the eyes.
- The isometric renderer is kept as a fallback: `?view=iso` in the URL, or automatically when the browser has no WebGL.
- Wall writing: in first person every house wall can be written on (the "wall not visible from the camera" check only applies to the isometric view).

**Files**: `client/fp-world.js`, `client/fp.js` (new), `vendor/three.min.js`, `vendor/three.LICENSE.txt` (new), `client/render.js` (dispatch to the new renderer), `client/input.js` (aim and movement from the view, mouse capture), `client/ground.js` (exports `bakeTile`), `client/wallwrite.js`, `threat.js` (incoming-fire wedges relative to the view), `modules/characters.js` (`WL_CHARS.look3d`), `modules/graffiti.js` (`bitmap`), `modules/interiors.js` (exports `writingSpot`), `modules/loader.js` (scripts, `BUILD = 'v86'`), `index.html` (help text), `tests/golden.js` (scenes use `?view=iso` and read the `#game` canvas), docs.

**Tests**: see the PR for the run. The pixel golden test keeps covering the isometric view (`?view=iso`); the first-person view has no pixel golden yet (WebGL output differs between GPUs and software rasterisers).

**Risks / limits (first stage)**
- Visual detail is lower than the isometric renderer: figures are built from boxes, no shadows, interiors without decals and curtains, upper floors are hollow (only the first floor is playable, as before).
- Real-device performance is not measured. Geometry is built in 48 m chunks within about 190 m of the player (5 ms budget per frame), ground tiles within 160 m.
- Fog of war of the isometric view (`modules/vision.js` cone) is not drawn: in first person the screen itself is the field of view. Enemies are hidden by walls, not by the cone shading.
- The rest of the client still keeps `CS.cam` as a box around the player (other modules read it); `WL_ENEMIES.setCamera` gets 0, 0.

**Revert**: revert the commit, or open the game with `?view=iso`.

## v86.1 - no boxes on the road

Owner request (14 Dec 2026): "remove all boxes from the road". In first person the garage boxes, mailboxes and crates that world generation put on the drawn asphalt or the pavement beside it stood in the street (about 220 per world). `sim/genworld.js` (`offRoad`) now moves every such outdoor container to the nearest free spot off the road (same road test as the ground drawing: road polygons plus the 42.5 px pavement band; not inside a building, not in a wall). Nothing is deleted: the container count, contents and the evacuation key are unchanged, and no random number is drawn, so the rest of the world is generated exactly as before. Car trunks and loot bodies are not touched.
New test `tests/offroad.test.js` (also in `npm test`): 0 containers on the road on seeds 12345, 31337 and 777, one key container each. `tests/golden.json` re-baselined (4 of 5 isometric scenes show moved boxes; dusk-walk unchanged).

## v86.2 - the whole game in Ukrainian

Owner request (14 Dec 2026): "Все має бути на українській мові" (everything must be in Ukrainian). Rule 2 already says game text is Ukrainian, but most of the interface and code comments were still Russian.
- All player-visible text is now Ukrainian: start screen and help, HUD, prompts and toasts, inventory, character, stash, trader, map, gang choice and descriptions, item, weapon, container, car and enemy names, save warnings, the loading screen, building labels and kiosk signs. Wall writing is unchanged (Ukrainian, English and Interslavic by design).
- District names: `world15.json` is generated data and keeps the editor's names (rule 6). `WL_CONFIG.DISTRICT_NAMES` holds the Ukrainian names by district id; `modules/loader.js` (browser) and `tests/harness.js` (Node) put them over `B96_WORLD.districts[].name` after loading. Ids are unchanged, so saves, gangs and spawn logic are unaffected.
- Russian code comments in `*.js` and `index.html` were translated to Ukrainian (rule 1). Logic is unchanged: every edited line was checked to keep the same code with only the Cyrillic text replaced. Two text-dependent spots were updated together with their strings: the door-sound regex in `modules/interiors.js` and the ammo-name prefix in `client/hud.js`; `tests/stairs.test.js` now looks for "Сходи".
- `BUILD = 'v86.2'` in `modules/loader.js`. `tests/golden.json` re-baselined: the isometric scenes show the Ukrainian labels (the world, actors and camera are the same as before).
- Documents: the Russian parts of `docs/` (plan, handoff context, roadmap, audit, task, visual style, sources) and of the older notes (`OPTIMIZATION_V65.md`, `RAID_V64_FIX.md`, `TERRAIN_V62_NOTES.md`, `LIGHTING_V67_NOTES.md`, `MATERIALS_V68.md`, `TEXTURES.md`) were translated to Ukrainian. Quotes of the owner are marked as translated.
- Not changed: the localStorage key, the save format, balance and ids.

**Revert**: revert the commit.
