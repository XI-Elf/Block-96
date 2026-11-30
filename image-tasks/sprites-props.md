# Image tasks: sprites, props, concept sheets

Every prompt = row text + STYLE + SPRITE + NEG (STYLE and NEG as in `terrain-walls-floors.md`).

SPRITE: Single object, isometric view: camera yaw 45 degrees, pitch 30 degrees, soft light from the upper left, fully transparent background (alpha PNG), bottom centre of the object touches the ground point, NO ground plane, NO baked ground shadow, no text. Real-world scale: a person is 1.8 m tall.

| file | size | prompt |
| --- | --- | --- |
| prop_birch.png | 1024x1536 | Leafless winter birch, white bark with black marks, frost on thin branches, faint violet-teal shading in the trunk, height 9 m. (props.png cell 0) |
| prop_poplar.png | 1024x1536 | Tall bare poplar, grey-brown bark, a few dead twigs, frost, height 10 m. (cell 7) |
| prop_lamp.png | 512x1536 | Steel street lamp on a concrete pole with a bent arm, lamp head UNLIT, rust at the base, blue-grey paint peeling, height 7.5 m. (cell 1) |
| prop_dumpster.png | 1024x1024 | Green wheeled waste container with plastic lid, dented, dirty, teal-green plastic. (cell 2) |
| prop_crate.png | 1024x1024 | Wooden crate with steel straps, weathered boards, stencil-free. (cell 3) |
| prop_shelf.png | 1024x1024 | Metal shelf rack with sacks and cardboard boxes, dusty. (cell 4) |
| prop_bench.png | 1024x1024 | Park bench with cast-iron legs and wooden slats, half the slats missing, peeling paint. (cell 5) |
| prop_pole.png | 512x1536 | Wooden utility pole with ceramic insulators and cut dead cables, height 8 m. (cell 6) |
| prop_garage.png | 1024x1024 | Single metal garage box, closed painted steel door, rust, sloped roof, faded teal paint. |
| prop_kiosk.png | 1024x1024 | Small street kiosk of metal and plywood, barred window, closed shutter, no signage text. |
| prop_barricade.png | 1024x1024 | Improvised barricade of welded steel beams, tyres, sandbags and a wrecked car door, rusty. |
| prop_barrel_fire.png | 512x1024 | Rusty oil drum with glowing embers inside, soot, weak warm orange glow only inside the barrel. |
| door_states.png | 2048x1024 (4x2) | Wooden door closed, with 3 bullet holes, splintered, off its hinges; steel door closed, dented, open; interior door ajar. Frontal-iso, no text. |
| int_furniture.png | 2048x1024 (4x2) | Wall unit cabinet, fold-out sofa, wardrobe, kitchen table with stools, iron bed, old CRT television on a stand, bookshelf, cream refrigerator. Same scale and angle in each cell. |
| facade_parts.png (optional) | 2048x1024 (4x2) | Wooden window frame with dirty glass and warm yellow curtain glow, steel entrance door with intercom panel, wooden apartment door, balcony railing with junk, rusty garage door, shop shutter, boarded window, metal grille. Frontal, no text. |
| weeds_sheet.png (optional) | 1024x1024 alpha, 4x4 | Top-down clumps of frozen dead weeds, dry reed tufts and low bare shrubs, each isolated on transparent background, frost on the stems, teal and violet-brown tones. |

## Concept sheets (reference only, not drop-in files)
- car_concept.png, 2048x1024: design sheet with front, rear, side and top views of an old boxy 1980s family sedan, wrecked and weathered, matte faded teal or oxblood paint, frost on the roof, unreadable plates, neutral grey background. Repeat for a small 4x4 hatchback, a utility van and a flatbed truck.
- Gang and faction turnaround sheets (front, 3/4, side, back, head close-up; neutral grey background; one saturated accent colour per gang): see `GANG_STYLES` colours in `modules/characters.js` (`STYLES`) and the faction list in `README.md`.
