# v81 - wall classes: thin partitions versus load-bearing walls

Owner request: not every wall is thin. Only doors and partitions inside private houses let bullets through; everything load-bearing stops them, and load-bearing walls are drawn visibly thicker.

## Census (world seed 12345, approximate wall length in metres, chunks overlap so treat as order of magnitude)
- Thin partitions inside private houses (all four house kinds): ~16,000 m, 0.14 m thick. Drywall.
- Load-bearing interior walls (new): panel blocks ~21,600 m, civic buildings ~9,000 m, industrial ~180 m, garage dividers ~3,700 m. Panel, civic and industrial walls are now 0.35 m thick (were 0.14-0.30 m); garage dividers keep 0.2 m.
- Exterior walls (unchanged): panel 0.5-0.6 m, brick/stucco/block houses 0.5 m, civic 0.5 m, warehouses 0.5 m, garage rows 0.3 m, wooden houses 0.5 m. Wooden exterior walls stay the only exterior class a rifle can pierce.
- Doors: 58,000 segments, 0.14 m, pierceable as before.

## Rules
- Pierceable: doors, interior partitions of private houses (drywall), wooden exterior walls (thin material cap).
- Not pierceable (a rifle too): interior walls of panel blocks, civic buildings, industrial halls (concrete), garage dividers (concrete), brick/block/panel exterior walls.
- Code: `modules/interiors_sim.js` (`BEAR_T`, `wl.bear`), `sim.js` `wallMat` (`bear` walls are concrete). Rollback: the same `?off=pen` switch disables all penetration.
- Tests: `tests/mechanics.test.js` section D (every panel/civic/industrial interior wall is bearing, no private-house wall is, bearing walls are at least 3.4 px thick versus <= 2.6 px, rifle vs both classes).
