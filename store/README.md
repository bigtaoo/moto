# Store listing

Material for the publication forms. Nothing here ships in the game build. The Playgama form is
what the fields below are shaped for; `crazygames.md` says which of them CrazyGames takes and
what it wants that we do not have yet.

## Texts

`<lang>/` holds one file per field, UTF-8, in each of the fifteen languages the game speaks (`CODES` in
`src/i18n/index.ts`): en, zh, de, fr, es, it, pt, pl, ru, ja, ko, vi, tr, th, id. Rewritten in P02 (2026-12-26) for the
rides, the roads and the lab of round three. `scripts/storeText.test.ts` goes red when a number, a key or a name in
them no longer matches the code, when a language or a file is missing, or when a short description is too long. No
native speaker has read the fourteen translations.

| File | Field |
|---|---|
| `name.txt` | Title: `Dummy Brawl` in every language, the same as the in-game logo (Playgama 3.5.1) |
| `short_description.txt` | One sentence, at most 120 characters |
| `description.txt` | The full description: the hook, seven feature lines, the race length |
| `controls.txt` | Touch, keyboard, mouse and gamepad controls, as the game implements them (`src/view/input.ts`) |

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

`screenshots/` has nine real frames: five landscape at 1920x1080 and four portrait at 1080x1920. Six are races the bot drove, with the HUD; three are pages of the crash lab. All in English. All nine were taken again on 2027-01-01, after §3.3.281–284 changed the camera, the riders in front, the exhaust flames and the lights on the traffic; the crash tower took the place of the car park:

| File | Road or page | Ride | Time of day | Moment |
|---|---|---|---|---|
| `landscape_1_meadow` | Rookie Meadow | Test Scooter | noon | INTO THE WALL! +$100 and a 2x KO chain: a rival upside down by the wall |
| `landscape_2_funfair` | Dizzy Funfair | Inflatable Duck | noon | INTO THE WALL! +$100 and a 3x KO chain, the big wheel behind |
| `landscape_3_harbour` | Crane Harbour | Hospital Bed | dusk | KO +$60 and a 3x KO chain with a baseball bat, a security car alongside, containers and a crane behind |
| `landscape_4_lab` | The crash lab's front page | | | All fifteen departments, sponsor money to take, what to spend on next |
| `landscape_5_airport` | Runway Nine | Luggage Trolley | noon | INTO TRAFFIC! +$100 and a 3x KO chain: a rival thrown over a tanker |
| `portrait_1_meadow` | Rookie Meadow | Test Scooter | noon | A fight of four, a slap landing, comic star on the hit |
| `portrait_2_tower` | The crash tower, in the crash lab | | | Floor 128, class S: what each of the three stars asks for |
| `portrait_3_lab` | The Workshop, in the crash lab | | | The traffic cone at six stars, ready for its next plate |
| `portrait_4_snow` | Frost Pass | Bumper Car | noon | FIRST KO! +$310 and a 2x KO chain |

To make them again:

```
npm run build
node scripts/store_shots.mjs dist                  all nine, into store/screenshots/, about a minute
node scripts/store_shots.mjs dist --only L2,P3     some of them
node scripts/store_shots.mjs dist --scout <dir>    a frame every 2.5 s of each race, to pick a moment
node scripts/store_shots.mjs dist --scout <dir> --near   every 0.2 s round the moment picked
```

- The same build gives the same pictures. Of two runs on 2026-12-27 six files were identical byte for byte; the other three differed in 4, 12 and 15 pixels, by one step of 255, which is the graphics card's rounding.
- `SHOTS` at the top of the script says which road, ride, time of day and second each picture is. A race that starts on another road than the one named stops the script.
- The lab pages, and the races of class C and up, use the save of a player the growth model has played for 32, 52 or 60 hours (`scripts/ui_audit/lives.ts`), always in the first season: later seasons put other names on the roads. A change to the economy changes the numbers in those pictures, and a change to `src/sim` can change what happens at the chosen second: look at them again after either.
- Look at each one at full size, and at 448 pixels wide, which is about what the catalog shows.

Earlier sets: [§3.3.106](../docs/轮次/3.3.101-110.md) (2026-12-09), [§3.3.130](../docs/轮次/3.3.121-130.md) (12-14), [§3.3.173](../docs/轮次/3.3.171-180.md) (12-22, the one in the Playgama catalog now), [§3.3.248](../docs/轮次/3.3.241-250.md) (12-26 and 12-27, never uploaded). The covers and the trailers were left as they are: the staged meadow still looks like the game, and it is the road a new player sees first.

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

## Putting it on Playgama (R12)

The English texts and the nine screenshots went into the form on 2027-01-01 (ids in [发布记录](../docs/发布记录.md)). **The
catalog has not been updated since**, so the game page still shows the old ones; step 4 is what is left, and it goes best with
the next build. The form holds one title, one description and
one how-to-play text, all in English, and has no place for the other languages. `store/<lang>/` for the other fourteen
is kept for a platform that asks for them; if the console turns out to have a field per language, that is where they go
(to be checked by whoever has the console open).

Each step below changes the listing, so ask the user first, as the R12 card says.

1. **Texts.** With `update_application_form`, or by hand in the console:

   | Field of the form | From |
   |---|---|
   | Title (`title`) | `en/name.txt`; it already says this |
   | Description (`description`) | the whole of `en/description.txt`. Done 2027-01-01 |
   | How to play (`howToPlayText`) | the sentence below, then the whole of `en/controls.txt`. Done 2027-01-01. The field asks for the aim of the game as well as the keys |
   | Languages (`supportedLanguages`) | nothing to do. All sixteen codes are ticked: our fifteen languages, with Portuguese under two codes, `PT_PT` and `PT_BR` |
   | Story (`story`), category, engine, devices, orientation | leave |

   > Finish a cup in the top three to move up a division. Knock rivals off on the way for cash: slap them, shove them
   > into traffic, or land on them off a ramp.

   `short_description.txt` has no field on this form. It is for a platform that asks for one line.
2. **Screenshots.** Upload the nine in the order `landscape_1` to `landscape_5`, then `portrait_1` to `portrait_4`, all
   to the one Screenshots field: `start_media_upload` with kind `screenshot`, the PUT, then `confirm_media_upload`. The
   tools can only add. The nine were added on 2027-01-01. The user still has to delete the nine of 2026-12-23 in the console by hand; the list of their ids is in
   the 12-23 19:08 row of [发布记录](../docs/发布记录.md).
3. **Covers and videos.** Nothing: the ones in the form stay.
4. **Send it.** `send_playgama_catalog_update` with the new build, after the user's yes to that question alone. It goes
   to every player at once. Texts and pictures saved in the form go along with it.
5. The catalog keeps old pictures: 28 were counted on 12-23, although the form had nine. Deleting them from the form does
   not take them off the game page, and no tool here does; only Playgama can.
