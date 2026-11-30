# Image generation tasks

Prompts for image generators (done by hand by the project owner; no image generation happens in CI).
Style for everything: vivid saturated doomer wave, early-2000s Ukrainian panel-block city, deep winter, seven years after a catastrophe. No references to Russia or "post-Soviet". No text, logos or watermarks inside any image.

| File | Contents | Priority |
| --- | --- | --- |
| `terrain-walls-floors.md` | Seamless tiles: terrain (asphalt, pavement, earth, park, water, rail ballast, wasteland, industrial yard, snow, marsh, forest...), roof, floors, wall facades. Shared STYLE / TILE / FRONT / NEG blocks. | 1 (terrain first) |
| `sprites-props.md` | Isometric sprites: trees, lamp, props, doors, furniture; concept sheets for cars and gangs. | 2 |

Rules of the game that affect every texture (see `TEXTURES.md`, `client/ground.js`):
- The game multiplies a texture by `base / TEXMEAN`, so a texture only carries structure. After replacing a file, update its `TEXMEAN` entry to the "mean RGB" in the prompt table and raise `base` in `client/ground.js`.
- Terrain is drawn top-down, rotated 45 degrees and squashed 1:2. No perspective, no baked light or shadows, no dominant direction (except where stated).
- Tiles are 512 px today; 1024 px is requested for quality, so halve `sc` in `texFill` calls.
- Terrain types without a data layer (forest, marsh, wasteland, industrial yard, ice, snow, cobble) need a new layer in the map data before the texture shows up.
- Cars and characters are procedural (`modules/vehicles-draw.js`, `modules/characters.js`); their concept sheets are reference only, not drop-in files.

The Russian-language working document with the full three-column table lives in the project's Docs.
