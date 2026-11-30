# Image tasks: terrain, walls, floors (texture prompts)

Based on v85 (`client/ground.js`, `TEXTURES.md`, `MATERIALS_V68.md`). Every prompt = the line below + STYLE + TILE + NEG.
The game multiplies each texture by `base / TEXMEAN`, so after replacing a file update `TEXMEAN` to the "mean" value given here and raise `base` in `client/ground.js`. If a 1024 px tile replaces a 512 px one, halve `sc`.

## STYLE
Doomer wave aesthetic: saturated cold twilight palette of deep indigo, teal-cyan and violet-magenta undertones, with rare warm sodium-orange and rust accents; nostalgic melancholic early-2000s Ukrainian panel-block city in deep winter, seven years after a catastrophe. Rich vivid colour grading, but every material is dirty, weathered and matte. High-detail photoreal albedo texture. No text, no logos, no watermark, no modern branding.

## TILE
Seamless tileable texture, perfectly flat top-down orthographic view, flat albedo only: no baked lighting, no cast shadows, no highlights, no vignette, no perspective, no unique landmark that reveals the repeat, no dominant direction, edges match on all four sides. Square 1024x1024.

## FRONT (walls)
Seamless tileable texture, flat frontal orthographic view of one storey (3.6 m wide, 3.1 m high), flat albedo only, no baked lighting, no cast shadows, NO windows, NO doors, NO signs, NO balconies, NO pipes crossing the frame, no vignette, edges match on all four sides.

## NEG
text, letters, logos, watermark, visible seams, border, frame, perspective, vignette, cast shadow, directional light, glossy reflections, lens flare, people, cars, furniture, modern objects, plastic, cartoon, painterly, flat vector

## Terrain (TILE)
| file | mean RGB | prompt |
| --- | --- | --- |
| asphalt.png | 74,80,98 | Cracked patched asphalt road: deep blue-violet tarmac, fine gravel grain, hairline cracks filled with tar, oil stains with faint teal-magenta tint, a few frozen puddle patches with pale cyan ice, thin frost dust. No road markings, no manhole covers. |
| pave.png | 98,100,114 | Old square concrete paving slabs 50x50 cm with dark joints (about 13 slabs across), weeds and teal moss in the joints, chipped corners, a few cracked slabs, cold lavender-grey concrete, sand and salt grit. |
| earth.png | 84,90,82 | Frozen dark soil of an old courtyard: compacted dirt, dead yellow-grey grass, thin snow crust in hollows, small frozen puddles with cyan ice, scattered gravel, cold green-teal undertone. |
| grass_park.png | 70,96,84 | Winter city-park lawn: frost-covered dead grass in teal, olive and blue-green, patches of dark soil, fallen leaves in muted violet and ochre, thin snow in hollows. |
| water.png | 34,78,108 | Dark winter river water from above: deep teal-blue with violet depth, slow current ripples as soft streaks, thin floating ice plates in pale cyan, faint oil sheen. No sky reflection. |
| ice_shore.png | 150,180,198 | Frozen river edge from above: cracked ice sheets, snow crust, dark open-water gaps, pale cyan and lavender tint, frozen reeds. |
| rail_ballast.png | 96,92,104 | Railway ballast bed: angular crushed stone in violet-grey, oil-black stains, rusty orange flakes, dead weeds, frost. No rails, no sleepers. |
| wasteland.png | 92,88,84 | Abandoned vacant lot: bare frozen clay and rubble with brick crumbs, dead tall weeds, patches of dirty snow, rusted wire scraps, dark mud ruts, warm rust-orange and cold violet contrast. |
| industrial_yard.png | 110,108,118 | Factory yard ground: cracked concrete slabs with oil and rust-water stains, metal shavings, puddles of frozen oily water with teal-magenta sheen, dirty snow at slab edges. |
| concrete.png | 150,152,164 | Old pale lavender-grey concrete slab ground: stains, faint rain streaks, small cracks, dust, dark oil spots, expansion joints every 2 m. |
| gravel.png | 104,102,108 | Coarse gravel surface: mixed grey, brown and slate stones, packed dirt between, thin frost. |
| mud_ruts.png | 88,76,70 | Frozen mud track with two tyre ruts running left to right (directional), frozen clods, straw and wood chips, violet-brown with cold teal ice. |
| snow.png | 190,200,222 | Trampled urban snow: blue-lavender white, brown dirt specks, grit and salt, slush patches, no footprints, no sparkles. |
| cobble.png | 92,92,102 | Old granite setts: rounded uneven stones in blue-grey and violet, moss and dirt in joints, asphalt patches, frost. |
| forest_floor.png | 66,78,70 | Winter forest floor: frozen needle litter and dead leaves, fallen twigs, thin snow patches, dark moss, teal-green and plum-brown. |
| marsh.png | 58,82,76 | Frozen marshland: dark stagnant water with thin ice, tussocks of dead reeds, black peat mud, toxic teal-green algae film, rust-orange runoff streaks. |
| metal_deck.png | 98,94,100 | Steel diamond-plate deck of a river pier: rusty orange bleeding through blue-grey paint, welded seams every 128 px, frost, oil stains. |

## Roof and floors (TILE)
| file | mean RGB | prompt |
| --- | --- | --- |
| roof.png | 88,98,118 | Flat roof of a prefab apartment block from above: bitumen roofing felt in parallel strips, patched seams, rust stains, small frozen puddles with cyan ice, thin snow dust, blue-violet tarred surface. |
| floor.png | 128,128,128 | Worn apartment floor, scuffed faded surface, neutral mid-grey, low saturation (used as an overlay). |
| floor_linoleum.png | 124,116,128 | Old scuffed linoleum with a faint geometric pattern, faded mauve-green, cracks and worn paths. |
| floor_parquet.png | 116,86,84 | Worn herringbone parquet, varnish gone, dark gaps, scuffs, warm brown with plum tint. |
| floor_tile.png | 118,130,136 | Small square ceramic floor tiles 10x10 cm, cracked stained grout, dull teal-white with chips. |

## Walls (FRONT)
| file | mean RGB | prompt |
| --- | --- | --- |
| wall_panel_grey.png | 112,116,138 | Large prefabricated concrete panel wall of a nine-storey apartment block: deep dark seams with tarred sealant, rust and white salt streaks, chipped patches of bare concrete, peeling blue-grey paint, cold lavender tint. |
| wall_panel_ochre.png | 150,128,112 | Faded ochre-peach painted prefab panel wall: panel seams, peeling paint revealing grey concrete, orange-brown rust bleed, soot, subtle magenta-pink fading. |
| wall_brick.png | 124,78,84 | Old dark red-plum brick wall, regular bond (bricks 25x6.5 cm), soot-blackened, white efflorescence, spalled bricks, cement repairs, moss at the bottom edge. |
| wall_stucco.png | 142,130,138 | Dirty cracked plaster facade painted dusty mauve-grey, large fallen patches showing brick, damp stains, hairline cracks, coal soot. |
| wall.png | 118,118,130 | Weathered concrete panel wall, faint seams, stains, cold grey with violet undertone. |
| wall_industrial_brick.png | 104,84,92 | Factory wall of dark red-brown brick with a pale concrete band every 1.5 m, oil and smoke stains, rusty steel plates bolted over holes. |
| wall_garage_metal.png | 100,90,96 | Flat riveted painted steel sheet of a garage block: faded blue-grey and ochre paint, orange rust bleeding through, welded patches, dents. No door shape. |
| wall_corrugated.png | 94,100,112 | Vertical corrugated sheet-metal cladding, 10 cm rib pitch, faded teal-grey paint, rust at seams, dented panels. |
| wall_container.png | 104,82,86 | Shipping container side: vertical corrugated ribs, faded oxblood red, teal or mustard paint, scratches, rust at the bottom, no markings. |
| wall_wood.png | 96,84,82 | Old weathered log or board wall: grey-brown planks with deep cracks, peeling faded green-teal paint, nail heads, moss. |
| wall_church.png | 150,146,154 | Old whitewashed stone wall: thick lime plaster with large fallen patches showing rough stone, soot, damp stains, green mould at the base, cold lavender cast. No paintings, no crosses. |

Sprites, props, vehicles and character concepts: see the project document (not mirrored here).
