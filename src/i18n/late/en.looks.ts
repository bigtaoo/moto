// The names of the looks the lab gives (G04, G08), part of the late words: each language's `xx.late.ts` takes
// its own of these in, so they come in the same chunk.

export const LOOKS_EN = {
  // G04: the looks only the dummy's level gives
  src_level: 'Level reward',
  hat20: 'Hard hat',
  hat21: 'Warning beacon',
  hat22: 'Laurel wreath',
  paint21: 'Blueprint',
  paint22: 'Heat Map',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Sponsor reward',
  hat23: 'Roll of tape',
  hat24: 'Dented helmet',
  hat25: 'Tiny umbrella',
  hat26: 'Noodle bowl',
  hat27: 'Giant nut',
  hat28: 'Foam cube',
  paint23: 'Duct Tape',
  paint24: 'Dented Chrome',
  paint25: 'Fine Print',
  paint26: 'Hot Broth',
  paint27: 'Rusty Bolt',
  paint28: 'Soft Landing',
};

export type LooksTable = Record<keyof typeof LOOKS_EN, string>;
