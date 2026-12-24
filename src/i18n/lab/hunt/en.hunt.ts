// The bounty hunt's words (src/i18n/lab.ts).

export const WORDS = {
  // G21
  what: 'Chase the boss for 90 seconds. It never comes off, but every hit is worth points.',
  first: 'Your three best runs of the week add up. Start with one.',
  judge: 'Examiner',
  lv: 'Level {n}',
  up: 'All lines crossed last week: one level up',
  asks: 'Needs',
  yours: 'You have',
  go: 'Start run {n}',
  pay: 'Up to {n}',
  runs: 'Your best {n} runs this week',
  sum: 'Total',
  lines: 'Three lines to cross',
  all: "Cross all three and next week's boss is a level higher.",
  next: 'Next week',
  leave: 'Leave a run and you start it again. It costs nothing.',
  off: 'Points knocked off',
  bars: 'Bars emptied: {n}',
  hit: 'One of your best three: it counts',
  miss: "Not one of your best three, so it doesn't count",
  more: '{n} to go to the next line',
  done: 'All three lines crossed',
  new: 'Line crossed!',
  last: 'Still owed from last week',
  rule: 'Every hit on the boss is worth points',
};
export type HuntKey = keyof typeof WORDS;
