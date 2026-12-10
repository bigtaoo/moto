// S12 (§3.3.108): what each rival says, in C.ROSTER order: [its habit's big moment, knocking the player
// off, hit by the player]. One file per language, each its own lazy chunk (src/view/talk.ts loads the one
// being read). Every language has the same shape; src/view/talk.test.ts checks it.

/** Seven rivals, three lines each: [moment, KO on the player, hit by the player]. */
export type Lines = readonly (readonly [string, string, string])[];

export const LINES: Lines = [
  ['Mine now.', "Should've braked!", "Hey, that's my lane!"], // Bumper
  ['Wheee!', 'Oops! Sorry! Not sorry!', 'Whoa-whoa-whoa!'], // Wobbles
  ["You'll pay for that!", 'Told you.', 'Ow! Again?!'], // Dent
  ['Thanks for the tow!', 'Stuck to you!', 'Hey, no fair!'], // Sticker
  ['Too close! Too close!', 'Sorry! Sorry!', 'Why me?!'], // Nugget
  ['See you at the finish!', 'Out of my way!', 'Watch the paint!'], // Torque
  ['Ooh, mine!', 'Finders keepers!', 'Hey, I found that!'], // Crumple
];
