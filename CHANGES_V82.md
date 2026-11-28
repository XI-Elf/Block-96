# v82 - closed stairwell, LOD measurement

- Upper floors are postponed by the owner. Small step instead: pressing E next to a stairs flight (351 panel and civic buildings) that is closer than any door or window says the stairs up are blocked. `modules/interiors_sim.js` `stairsNear`, `use`. `tests/stairs.test.js` 7/7.
- v77.3 audit (no code change): narrowest interior door 0.9 m (panel, civic, industrial), 1.1 m in private houses; widest agent is 0.7 m across. 833 of 1837 buildings are taller than one floor but only the first floor is playable. There is no separate car/pedestrian navigation graph.
- v79.4 LOD: not implemented, on purpose. The plan allows it only for a confirmed hotspot. Node simulation tick, seed 12345, 1800 ticks after 5 s warm-up: night (01:00, 617 mobs) P50 2.48 / P95 4.44 / P99 5.63 ms, max 9.4; day (13:00, 267 mobs) P50 0.59 / P95 2.50 / P99 3.10 ms. The 60 FPS frame is 16.7 ms, so the simulation is not a hotspot in Node. Phone cost is unmeasured; a real-device profile has to come first.
- Regression: pry 13/13, behavior 63/63, extras 22/22, save-dom 37/37, passability 47/47.
