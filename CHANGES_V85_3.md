# v85.3 - wall writing on houses

**What changed**
- Every third residential house (panel blocks and private houses) now carries one wall writing. The share is a setting: `B96_GRAFFITI_CFG.share` in `modules/graffiti.js` (default `1/3`; also `?signs=0.5` in the URL for testing). Raising it only adds houses; nothing else needs to change.
- Rule: at most one writing per house. The old per-wall random chance (several writings on one house, Russian text) is removed.
- Phrase set: 75 Ukrainian phrases (no profanity), among them Ukrainian renderings of the non-vulgar lines of the supplied sample sheet, 14 text styles (6 local OFL fonts, colours taken from the supplied sample sheet). The house is chosen by a low-discrepancy sequence, the phrase by "least used, and not repeated within 300 m" (test: no repeat within 150 m). Fully deterministic, no `Math.random`.
- Players can write on a wall themselves: press `G` next to a wall of a residential house (outside, wall visible from the camera, no generated writing on that house). Up to 4 lines (separate with `/`), 8 styles, Enter to write, "Стерти" removes your own writing. Stored in `save.tags` (optional field, old saves load unchanged; max 300 entries).
- Owner decision 02.12: the sheet's lines are added in two languages: Ukrainian renderings plus the Russian originals (all 42 lines except one that is a slur against a group of people), including the vulgar ones. `B96_GRAFFITI_CFG.languages` (`['uk','ru']`; set `['uk']` to switch Russian off). NOTE: this contradicts README/AGENTS rule 2 (no Russian in the game); the owner should update the rule or switch Russian off.
- (Earlier note, superseded) The supplied archive `teksty_bez_fona.zip` was used as a style reference only (fonts, colours, layout). Its texts are Russian and partly vulgar, which breaks the project language rule, so none of them are used.

**Files**: `modules/graffiti.js` (rewritten), `modules/interiors.js` (`streetWriting`, `writingSpot`), `client/wallwrite.js` (new), `modules/save.js` (`tags`), `modules/loader.js`, `index.html` (help line), `assets/fonts/graffiti-*.woff2`, `assets/fonts/fonts.css`, `assets/fonts/OFL-Graffiti.txt`, `tests/graffiti.test.js`, `tests/golden.json` (re-baselined: walls changed).

**Risks / limits**: the copyright lines in `OFL-Graffiti.txt` come from the font name tables (Reserved Font Names: the subsets are renamed `B96 ...`); the owner should confirm the licence entry. A writing is placed on the widest free stretch of a camera-visible wall; a house whose visible walls have no free 2.4 m stretch gets none. Upper floors and sides hidden from the camera never carry writing.

**Revert**: revert the commit; `save.tags` is ignored by older code.
