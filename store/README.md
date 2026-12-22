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

All four are one staged moment on Rookie Meadow: the player riding the shopping cart, the bat through
a rival, the comic star on the hit, the rival somersaulting off its own scooter, traffic and the pack
running away down a blue-sky road. They replace two earlier sets -- a wide Frost Pass shot with a dummy
the size of a thumb, then a close Neon Coast one where the dummy flew with nothing under it and nothing
hitting it. The catalog serves the cover at about 448 px wide; at that size a cover has to say in one
glance what the game is, which is dummies knocking each other off silly vehicles.

| File | Size | Frame |
|---|---|---|
| `cover_landscape_1920x1080.png` | 16:9 | The frame trimmed of the dead asphalt, title in the sky over the player's left shoulder |
| `cover_square_800x800.png` | 1:1 | The same frame cut to 1000x1000 around the fight |
| `cover_portrait_1080x1920.png` | 9:16 | The same moment shot portrait, title in the top half |
| `cover_portrait_800x1200.png` | 2:3 | The portrait frame cut from the top, dropping the empty road |

`shots/` keeps the two clean frames they are built from, so a re-run reproduces them exactly.
`scripts/store_covers.py` (PIL) composes them: `python -I scripts/store_covers.py store/shots store/covers`.
- The crops were set by looking at the cover at the 448 px the catalog serves and at 224 and 160: the
  trim is what buys the dummy and the bat their last 10% and lifts the title clear of the player's head.
  The camera was left alone -- some thirty variants (lower, pulled back, closer, side-on, front three-quarter)
  all lose more than they win. The front three-quarter angle is the one worth remembering: it is the only
  one where the shopping cart reads as a shopping cart, but the dummy and the bat come out small, so it
  makes a better screenshot than a cover.
- The title is drawn like the in-game logo: the crash-test badge over "DUMMY BRAWL" in Arial Black, yellow `#f2c230` with an ink `#16161a` outline and drop shadow. `cover(..., left=)` puts it somewhere other than the middle.
- The frames come from `scripts/stage_cover.mjs`, which builds the moment rather than waiting for it: a real
  race is frozen mid-way, the pieces are moved to their marks, and only the ragdoll, the loose scooter and
  the comic star are allowed to carry on while the camera is placed by hand. Nothing is drawn that the game
  does not draw itself. It shares `capture_trailer.mjs`'s clock shim, so nothing reaches telemetry.
  - `node scripts/stage_cover.mjs dist-cg --out store/shots --tag cover --only land`
  - `node scripts/stage_cover.mjs dist-cg --out store/shots --tag cover --only port --w 1080 --h 1920`
  - The `SCENE` and `CAM` tables at the top of that file are the composition; `SHOTS` is the list to take.
  - `scripts/capture_cover.mjs` is the older way -- the bot's chase camera moved in close on whatever the
    race threw up. Kept for a quick candidate frame; the covers no longer come from it.
  - The style `#app > :not(canvas){visibility:hidden}` hides the HUD for the clean frames.

## Screenshots

`screenshots/` has nine real frames with the HUD: five landscape at 1920x1080 and four portrait at 1080x1920, one per road. The bot drove each race.

R1 ([§3.3.106](../docs/轮次/3.3.101-110.md), 2026-12-09) re-shot all nine, and the four covers from the same staged moment, so they show the wave-1 look: curves and hills, each road's sky and landmarks, weather, speed lines and skid marks. Same file names and sizes.

R5 ([§3.3.130](../docs/轮次/3.3.121-130.md), 2026-12-14) re-shot all nine for round two's time of day and camera moves.

The 2026-12-22 re-shoot ([§3.3.173](../docs/轮次/3.3.171-180.md)) took all nine again with the same script and settings, for the road-sign HUD (U01–U08) and the polish of §3.3.161–172. Each road and time of day is the one R5 used:

| File | Road, cup race | Time of day | Moment |
|---|---|---|---|
| `landscape_1_meadow_ko` | Rookie Meadow, race 1 | noon | Bat KO by the windmill, comic star on the hit |
| `landscape_2_desert_pan` | Dust Bowl, race 3 | dusk | Two KOs at once under the low sun, two stars |
| `landscape_3_autumn_brawl` | Maple Run, race 2 | morning | INTO TRAFFIC +$100, four riders thrown about among the cars, leaves falling |
| `landscape_4_snow_knockoff` | Frost Pass, race 4 | night | Frying-pan KO into a 2x chain in the headlights, snow falling |
| `landscape_5_dusk_traffic` | Neon Coast, race 1 | dusk | DODGED and KO between two cars, sun on the sea |
| `portrait_1_meadow_ko` | Rookie Meadow, race 1 | noon | The same bat KO, portrait |
| `portrait_2_desert_ko` | Dust Bowl, race 4 | night | KO by the street lamps, the rival flying off in a star |
| `portrait_3_snow` | Frost Pass, race 1 | noon | INTO TRAFFIC +$100, a rival thrown onto a pickup |
| `portrait_4_dusk_traffic` | Neon Coast, race 2 | night | KO beside the police car among headlights |

They come from `scripts/store_shots.mjs`, which seeds the save's `cup.race` and `div`, lets the bot drive, and keeps a frame every
2.5 s of race time. The first 5 s are left out because of the Playgama logo. The covers were left as they are,
because the staged meadow at noon is the time of day a new player sees in race 1. The trailer was left too: its
moments still play the same, and the hover trailer does not reach the catalog anyway.

## Trailers

`store/video/` is gitignored; the scripts rebuild it.

- `scripts/make_trailer.mjs` builds the CrazyGames trailer, in 16:9 and 2:3. It opens on the cover, as CrazyGames asks.
- `scripts/make_hover_trailer.mjs` builds the Playgama trailer, `trailer_playgama_1920x1080.mp4`, about 16 s long.
  - The catalog tile plays the trailer's **first six seconds** on mouse-over, cut by Playgama to 568x320 (`orig_length_h320_6so.mp4`). So this trailer opens straight on the fight: the shopping cart batting rivals and slapping one into a car, then the same slap from the roadside at half speed.
  - After the six seconds come two cuts of a dust-road race and the coast at sunset, and it ends on the cover.
  - Shots are filmed at 2560x1440 and the middle 1920x1080 is kept, which brings the camera a third closer and leaves the corner HUD out of frame.
- `scripts/gag_hunt.ts` finds the moments to film. It rides races headless the way `?bot` does and scores each player gag: a shove into a car, a haymaker, a stomp, a bowl, the player's own wipeouts.
  - The sim is deterministic, so `capture_trailer.mjs --at <tick>` with the same save films the same moment.
  - `--cine ±1 --speed 0.5` gives the race replay's roadside camera at half speed.
- Getting the trailer into the catalog is not solved yet ([round log §3.3.91](../docs/轮次/3.3.91-100.md)).
  - According to Playgama, the trailer reaches the catalog only with a submit that a **moderator** publishes.
  - Dummy Brawl is already live in the catalog, so a console submit is auto-reviewed and published within seconds. It never reaches a moderator, and the trailer did not reach the catalog on 11-30.
  - A catalog update (`send_playgama_catalog_update`) does not carry the trailer either. Worse, it counts as the last submit, which locks the console's submit until the form changes again.
  - So upload the trailer and submit it before any catalog update. If it still does not show, ask Playgama support.
