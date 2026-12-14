# v87 - painted look for the first-person view (work in progress)

Owner tasks (14 Dec 2026): make full 3D figures for Block-96 with Meshy, everything "with a painted vibe", start with the buildings, remake what is already in the game before adding anything new. Urban fantasy creatures are approved for later (`docs/URBAN_FANTASY.md`); none are in the game yet.

**What changed**
- Painted frame filter (`client/fp-paint.js`): the 3D frame and the weapon in hand are drawn into an off-screen target and shown through a light Kuwahara brush filter with a small warm shift and canvas grain. The HUD is not filtered. `?paint=0` turns it off.
- Painted building and floor textures for the 3D view (`assets/painted/`, 11 files): panel blocks, brick houses, plaster, sheds, concrete, corrugated rust, roofs, floorboards, linoleum, parquet and ceramic tiles. Generated in Meshy under the owner's account, made seamless and matched in mean light to the old tile of the same name, so building tints and lighting give the same brightness. Source, prompts and terms: `assets/painted/README.md`. The isometric view and `?paint=0` keep the old tiles; no existing asset was changed.
- GLB model loader for figures (`client/fp-models.js`, `vendor/three-gltf.min.js`, three.js GLTFLoader + SkeletonUtils r159, MIT): people, dogs, cars, guns and containers use a model when `assets/models/index.json` lists one, otherwise the old box figures stay. The list is empty for now.

**Files**: `client/fp-paint.js`, `client/fp-models.js`, `vendor/three-gltf.min.js`, `assets/painted/*` (new), `client/fp-world.js` (models, painted textures), `client/fp.js` (filter, gun models), `modules/loader.js` (scripts, `BUILD = 'v87'`), `tools/painted_textures.py` (new, not part of the build), `tests/fp-models.test.js`, `tests/painted-textures.test.js` (new), `docs/URBAN_FANTASY.md` (new), `README.md`, `TEXTURES.md`.

**Tests**: `npm test` (unit). The pixel golden test covers the isometric view, which these changes do not touch.

**Not verified / limits**
- The filter shader and the painted textures have not been seen in a real browser yet: this environment has no browser for WebGL. Check the first-person view on a PC and a phone before merging.
- Performance is not measured. The filter adds one full-screen pass with 36 texture reads per pixel; the textures are the same size as before (512x512). Measure P50/P95/P99 frame time with and without `?paint=0` on the same seed and device.
- The ceramic tile and parquet patterns repeat with a slightly visible joint every tile repeat (about 2-4 m).
- Commercial terms of Meshy output depend on the owner's Meshy plan; check before a public release.

**Revert**: `?paint=0` for one session; delete `assets/painted/` and the painted block in `client/fp-world.js` to remove the textures.
