// The flea market's words (src/i18n/lab.ts).

export const WORDS = {
  // G15
  what: 'Six stalls with new goods every day. The first one is free, the rest take cash.',
  first: 'Take what is free, then see what is worth your money.',
  free: 'Free',
  took: 'Taken',
  gone: 'Sold',
  fresh: 'New goods in {n} h',
  held: 'New goods after your next race',
  redraw: 'New goods',
  dearer: 'Costs half as much again each time, until tomorrow.',
};

export type MarketKey = keyof typeof WORDS;
