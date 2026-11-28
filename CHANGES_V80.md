# v80 - three owner-approved mechanics (flags ON by default)

Balance is affected on purpose (owner approval: thin-wall penetration, shotgun reload by shell, handheld flashlight). Each mechanic has a rollback switch.

## 1. Thin-wall bullet penetration
- `sim.js` `tryPierce`, `wallMat`, `bldgMat`; `config.js` `PEN` and a `pen` value per weapon (pistol 1.0, shotgun 0.8, rifle 4.0).
- Material resistance per metre-unit: drywall 0.4, door/wood 1.0, metal 1.5, brick 4.0, concrete 14.0. Thickness counted per material is capped (drywall 0.1, door 0.06, wood 0.25, metal 0.05), so a thin partition costs little and a panel or brick wall stops everything except the rifle through brick.
- A bullet that goes through leaves with reduced damage (not below 25%), at most 3 pierces. Crates, cars, water and borders are never pierced.
- Player bullets only: mob weapons have no `pen`, so mobs do not shoot through walls.
- Cost: 200 rifle bullets through three drywall layers add about 0.24 ms per tick (noisy baseline); realistic loads are negligible.

## 2. Shotgun and sawn-off reload by shell
- `config.js` `shell: 0.5` (seconds per shell, scaled by the reload multiplier); `player.js` shell loop, `sim.js` slot switch resets it.
- Firing while shells are being loaded and the magazine is not empty cancels the reload and fires. Other weapons are unchanged.
- Finding: the V1 reload counter runs 2x faster than the configured time (both `stepPlayer` and `player.js` count it down). Not changed in this release.

## 3. Handheld flashlight on F
- F toggles the flashlight when no car is within reach; with a car in reach F enters or leaves it as before. The touch button is still car-only.
- Effect: at night mobs' sight multiplier is 1.6 while the player's light is on (12 m to about 19 m); by day no effect. Cone drawn in `game.js` `drawLights`.

## Rollback
Flags: `WL_CONFIG.FLAGS = { penetration, shellReload, flashlight }` in `config.js`; for a quick check use `?off=pen,shell,light` in the URL. To revert the release, restore v79 files.

## Tests
`tests/mechanics.test.js` 35/35 (flags, weapon config, pierce cases, determinism, mob damage behind drywall on and off, shell reload cases, flashlight stealth night and day, F toggle). Regressions: behavior 63/63, extras 22/22, save-dom 37/37, pry 13/13, perception 11/11, districts-nav 10/10, gangs 141/142 (same known Vyshka failure, got 10).
