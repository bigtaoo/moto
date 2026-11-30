# Store listing

Material for the publication forms. Nothing here ships in the game build. The Playgama form is
what the fields below are shaped for; `crazygames.md` says which of them CrazyGames takes and
what it wants that we do not have yet.

## Texts

`<lang>/` holds one file per field, UTF-8. The languages are the seven the game is translated into: en, ru, es, pt, tr, de, fr.

| File | Field |
|---|---|
| `name.txt` | Title: `Dummy Brawl` in every language, the same as the in-game logo (Playgama 3.5.1) |
| `short_description.txt` | One sentence, under 120 characters |
| `description.txt` | The full description: the hook, five feature lines, the race length |
| `controls.txt` | Touch, keyboard and mouse controls, as the game implements them (`src/view/input.ts`) |

## Covers

`covers/` has the title over a real in-game frame. The title is the only text, with no borders, badges or store logos.

All four are one moment on Neon Coast: the dummy launched off its scooter, sailing over a van and
filling the frame against an orange sky. They replace the first set, which was a wide Frost Pass
shot -- a pale sky, no focal point and a dummy the size of a thumb. The catalog serves the cover at
about 448 px wide, and at that size the old one was a grey smear with yellow lettering on it.

| File | Size | Frame |
|---|---|---|
| `cover_landscape_1920x1080.png` | 16:9 | The whole frame, title left of the body |
| `cover_square_800x800.png` | 1:1 | The same frame cut to 1080x1080 around the body |
| `cover_portrait_1080x1920.png` | 9:16 | The same moment shot portrait, title in the top third |
| `cover_portrait_800x1200.png` | 2:3 | The portrait frame cut to 1080x1620 from the top |

`shots/` keeps the two clean frames they are built from, so a re-run reproduces them exactly.
`scripts/store_covers.py` (PIL) composes them: `python -I scripts/store_covers.py store/shots store/covers`.
- The title is drawn like the in-game logo: the crash-test badge over "DUMMY BRAWL" in Arial Black, yellow `#f2c230` with an ink `#16161a` outline and drop shadow. `cover(..., left=)` puts it somewhere other than the middle.
- The frames come from `scripts/capture_cover.mjs`: the built game played by the bot in headless Chrome, stepped by hand, with the chase camera moved in close onto a ragdoll that is still in the air. It shares `capture_trailer.mjs`'s clock shim, so nothing reaches telemetry.
  - `node scripts/capture_cover.mjs dist-cg --out shots --w 1920 --h 1080 --shots 20 --tag n --save '{"races":40,"div":4,"garage":{"cur":5,"owned":[0,5]}}'`
  - The save preset picks the road: div 4 is Neon Coast's orange sky, div 0 Rookie Meadow's blue one.
  - The style `#app > :not(canvas){visibility:hidden}` hides the HUD for the clean frames.

## Screenshots

`screenshots/` has nine real frames with the HUD: five landscape at 1920x1080 and four portrait at 1080x1920, one per road. The bot drove each race.
