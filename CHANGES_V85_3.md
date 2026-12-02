# v85.3 - wall writing on houses

**What changed**
- Every third residential house (panel blocks and private houses) now carries one wall writing. The share is a setting: `B96_GRAFFITI_CFG.share` in `modules/graffiti.js` (default `1/3`; also `?signs=0.5` in the URL for testing). Raising it only adds houses; nothing else needs to change.
- Rule: at most one writing per house. The old per-wall random chance (several writings on one house, Russian text) is removed.
- Phrase set: 83 Ukrainian phrases, among them Ukrainian renderings of the supplied sample sheet lines, 14 text styles (6 local OFL fonts, colours taken from the supplied sample sheet). The house is chosen by a low-discrepancy sequence, the phrase by "least used, and not repeated within 300 m" (test: no repeat within 150 m). Fully deterministic, no `Math.random`.
- Players can write on a wall themselves: press `G` next to a wall of a residential house (outside, wall visible from the camera, no generated writing on that house). Up to 4 lines (separate with `/`), 8 styles, Enter to write, "Стерти" removes your own writing. Stored in `save.tags` (optional field, old saves load unchanged; max 300 entries).
- Owner decision 02.12: writings in three languages: Ukrainian, English and Interslavic. The sample sheet's lines exist in all three (43 lines each; in the one line that contained a slur against a group of people only that slur line is left out), vulgar ones included, plus 41 extra Ukrainian phrases. Interslavic is written in Cyrillic (the supplied fonts have no Latin Extended-A). `B96_GRAFFITI_CFG.languages` selects languages (default `['uk','en','isv']`). No Russian text is used, so rule 2 stays intact. Interslavic and English texts are my translations: please have a native reader check them.
- (Earlier note, superseded) The supplied archive `teksty_bez_fona.zip` was used as a style reference only (fonts, colours, layout). Its texts are Russian and partly vulgar, which breaks the project language rule, so none of them are used.

**Files**: `modules/graffiti.js` (rewritten), `modules/interiors.js` (`streetWriting`, `writingSpot`), `client/wallwrite.js` (new), `modules/save.js` (`tags`), `modules/loader.js`, `index.html` (help line), `assets/fonts/graffiti-*.woff2`, `assets/fonts/fonts.css`, `assets/fonts/OFL-Graffiti.txt`, `tests/graffiti.test.js`, `tests/golden.json` (re-baselined: walls changed).

**Risks / limits**: the copyright lines in `OFL-Graffiti.txt` come from the font name tables (Reserved Font Names: the subsets are renamed `B96 ...`); the owner should confirm the licence entry. A writing is placed on the widest free stretch of a camera-visible wall; a house whose visible walls have no free 2.4 m stretch gets none. Upper floors and sides hidden from the camera never carry writing.

**Revert**: revert the commit; `save.tags` is ignored by older code.
