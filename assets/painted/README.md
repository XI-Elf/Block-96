# Painted textures (first-person 3D view only)

Hand-painted versions of the building and floor tiles, used only by the first-person view (`client/fp-world.js`, v87). The iso view and `?paint=0` keep the old tiles in `assets/`. Art direction: `docs/URBAN_FANTASY.md`.

## Source and terms

- Generated on 14 Dec 2026 in Meshy (image generation, Nano Banana Pro model, 1:1, 1024x1024) under the owner's own Meshy account, at the owner's request. Two images per prompt; one was chosen per tile.
- Terms: owner-stated, as for the other generated textures (see `README.md`, "Licence", and the asset register in PR #10). Check the owner's Meshy plan terms for commercial use before a public release.
- Processing (`tools/painted_textures.py`, not part of the build): the 1024 px image was captured from the owner's browser, the colour step across the wrapped edges was spread over 24 px so the tile repeats without a visible line, the mean light was matched to the old tile of the same name (so building tints and lighting give the same brightness as before), then it was resized to 512x512 with wrap-around.

## Files

| File | Used for (3D) | Prompt subject |
| --- | --- | --- |
| `wall_panel_grey.png` | panel blocks | grey concrete wall panels with dark joints and water stains |
| `wall_brick.png` | private houses | old red brick wall, uneven mortar, a few chipped bricks |
| `wall_stucco.png` | civic buildings, booths, interior partitions | weathered plaster/stucco, peeling patches |
| `wall.png` | sheds and default walls | whitewashed wall with flaking paint and cracks |
| `concrete.png` | garages, warehouses, fences, blocks | weathered cast concrete with rust streaks and form-tie holes |
| `rust.png` | industrial buildings | corrugated sheet metal with rust |
| `roof.png` | flat roofs | bitumen roofing felt in strips under patchy snow |
| `floor.png` | default floors | worn painted wooden floorboards |
| `floor_linoleum.png` | panel block floors | worn linoleum with a parquet-like pattern |
| `floor_parquet.png` | house floors | old herringbone parquet |
| `floor_tile.png` | civic floors | small square ceramic tiles, grey grout, cracked tiles |

Every prompt started with "Seamless tileable square texture, flat orthographic view, hand-painted painterly style with visible brush strokes, soft muted palette" and ended with "No objects, no perspective, no shadows, even flat lighting, pattern fills the whole square edge to edge."
