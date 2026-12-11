# Territory model plan

Status: plan, not implemented. Owner decision of 11 Dec 2026 lifted the 27 Nov 2026 ban on territory capture. Source: analysis report No. 1 (8 Dec 2026), checked against `main` at `b7f7c1a`. Each stage below is built only as a separate, explicit task approved by the owner (README rules 7, 10 and 11).

## Goal

Move from "a simulation of fights around the player" to "a city in which fights happen". The player's presence alone must not create fighters; losses must last; districts must be able to change hands without the player.

## What exists today (checked in code)

| Piece | Where | What it does |
|---|---|---|
| `nightPressure()` | `enemies.js:426-450` | At night keeps at least 16 hostile armed NPCs within 120 m of each player (`NIGHT_NEAR`, `NEAR_R = 1200`). Missing squads of 3 spawn 55-100 m away, out of sight, and get the player's position (`sq.known`, `alert = 2`) without any real noise. Falls back to street-gang templates when a district has none. Caps a district at 2.5x its night table. |
| `population()` | `enemies.js:376-407` | Refills every district to `B.target()` (day/night tables in `behavior/factions.js`). Losses are replaced on the next refill. |
| `nearLife()` | `enemies.js:452-467` | Moves existing civilians/dogs of the same district closer to the player; does not add population. |
| `sounds()` | `enemies.js:480+` | Real sound events make squads investigate. Basis for natural reactions. |
| District owners | `behavior/factions.js:78-95`, `enemies.js:129-134` | Static: 3 Administration, 1 Trade Coalition, 5 districts held by 8 gangs, 7 contested. |
| Active bubble | `enemies.js:470` `SIM_R = 2600` (260 m) | Farther NPCs sleep. |
| Gang clashes | `behavior/extras.js` | Hostile factions shoot each other when they meet. |
| Dense-night test | `tests/gangs.test.js:85-92` | Requires >= 12 hostile within 100 m and >= 16 within 120 m at night. Directly tied to `nightPressure()`. |

## Model

World state (in the world object, deterministic, seeded rng only):

- `s.terr.gangs[fac]`: `strength` (fighters alive in the field), `reserve` (fighters that can be sent), `recover` (per game hour), `districts` (ids held), `task` per squad.
- `s.terr.districts[id]`: `owner`, `control` 0..100, `garrison` (squad ids), `contestedBy`.
- Squads keep 1-3 members (rule 4) and exist whether or not a player sees them.

Events and reactions:

| Event | Reaction |
|---|---|
| Squad lost | Gang `strength` drops; the fighters do not come back until `reserve` refills. |
| District without garrison | `control` decays; a neighbour gang with spare reserve may move in. |
| Neighbour gang weak | Others may expand into its districts. |
| Low reserve | Fewer squads sent, less night activity. |
| Player leaves | The conflict goes on at squad level. |
| Player returns | Sees the result (new owner, fewer or more squads). |

Simulation levels: city level (16 districts, 8 gangs, control, reserves; cheap tick every few game seconds), squad level (position, size, task; outside `SIM_R`, no animation or navigation), active bubble (260 m, full NPCs as today). A virtual squad turns into NPCs when it enters the bubble and back into a record when it leaves, keeping size, position and task. Spawning only shows what already exists.

## Stages

Each stage is one PR with before/after test results. Order matters: do not remove `nightPressure()` before stages 1-2, or the city goes empty.

1. **Gang ledger.** Add `s.terr` with strength and reserve, filled from the save (or from the current tables for an old save) at world start and written back to the save after the raid. Compatible save migration. No behaviour change; tests stay green. Complexity: low. **Done:** `behavior/territory.js` (`WL_TERR`), save field `terr`, `tests/territory.test.js`. Base strength = night armed head-count of the gang's home districts (shared districts split evenly): brigada 24, cherdak 24, holodnogorskie 39, kazanskie 27, kooperativ 24, sektor 24, sobor 27, vyshka 30. Recovery is a placeholder: +25% of base at the start of each raid, capped at base (tune in stage 2). Street gangs, police, Coalition, civilians and dogs are not in the ledger.
2. **Losses count.** `population()` draws armed squads from the gang reserve instead of the table; reserve recovers slowly. Complexity: medium.
3. **Replace forced night spawns.** `nightPressure()` sends real squads from nearby districts' reserve with a task (patrol, raid); they learn the player's position only through `sounds()` or sight. The dense-night test stays unchanged (owner answer: keep the current density). Complexity: medium.
4. **District control.** `control` and owner change; `B.target()` and template lists read the current owner. Administration and Trade Coalition districts stay fixed (owner answer). The player's gang can gain and lose districts. Complexity: high.
5. **Squads outside the bubble.** Virtual squads move and fight at squad level beyond `SIM_R`; promote/demote at the bubble edge. Needs P50/P95/P99 before/after on the same seed (rule 8). Complexity: high.
6. **Resources.** Gang resources limit recovery and activity. Changes the economy, so it needs its own explicit task. Complexity: high.

## Success criteria

- The player's presence alone creates no fighters.
- Losses stay in the world state.
- Replenishment goes only through reserve recovery.
- Districts change owner without the player.
- Returning does not reset what happened.
- Night danger depends on the district's state.

## Owner answers (11 Dec 2026)

- **Night density:** keep the current one. After stage 3 the dense-night test (`tests/gangs.test.js`: >= 12 hostile within 100 m, >= 16 within 120 m) stays as it is; the density is reached with real squads sent from gang reserves, not with squads created from nothing.
- **Administration and Trade Coalition districts** cannot be captured. Only the 5 gang districts and 7 contested districts change owners.
- **The player's own gang** can gain and lose districts through the player's actions.
- **Persistence:** territory state (district owners, control, gang strength and reserves) is kept between raids. Each raid builds a new world (`S.newWorld(seed, ...)`), so the state is stored in the save and applied to the new world. This needs a compatible save migration: old saves without the field start from the default owners; the key `wastland.save.v1` stays. Planned as part of stage 1 (storage) and stage 4 (owners).


## Small inconsistencies found during the check

- `nearLife()` comment says "at least 2 dogs" at night, code requires 4 (`need = 4`).
- Comments and `tests/behavior.test.js:112` describe "Shakal" street gangs as 3-5 members; rule 4 caps squads at 3 and the code spawns exactly 3.
