# Block-96 v87 · The city at night

## Play

Enter the shelter, walk to the gate and hold E. Pick a gang. The same eight gangs now include elves (Vyshka, Sobor), dwarves (Brigada, Cherdak), orcs (Holodnogorskie, Kazanskie) and humans (Kooperativ, Sektor). Look for ears, goggles, tusks and scarf colours. Allegiance follows the gang. Heritage grants no damage, health or visibility bonus.

Check M during a raid for your reserve, supplies and district control. Patrols come from the existing city roster. An allied player adds six points of local presence. Losing a district takes away its production. Search containers and get out alive to earn up to six supplies. The loot still goes to the shelter. The Administration and Coalition keep their districts. The city series is split across PRs #23–28.

## Presentation

The WebGL scene uses a colour pass with ink contours, stepped shading and hatching, a procedural winter sky, lit windows, sights and cuffs. The overlay stays at screen resolution. Shift+M toggles sound. Rifle and shotgun reports have directional layers, a low transient and room response. Wind recedes indoors. Different tones signal extraction and death.

The title illustration in `assets/watch.png` was generated for Block-96 with OpenAI image generation. No external artwork or audio samples were downloaded. Existing font and three.js notices remain in place.

## Verification and rollback

Run `npm test`, `npm run build`, then `npm start`. In a second shell run `node tests/first-person.js` and `B96_SERVE=dist node tests/first-person.js`. These use a disposable Chromium context and invoke the raid picker and settlement directly. Test walking through the gate separately. For the legacy isometric camera run both golden scripts. The historical hashes predate changes to patrol positions. Do not regenerate them without reviewing the scenes.

The territory ledger is an optional field under the existing save key. Older clients can discard that field when saving. Back up browser storage before reverting. Revert the presentation PR to restore the previous renderer and audio, then revert the city PRs in reverse order if the simulation must also be rolled back.
