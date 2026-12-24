// The sponsors' words (src/i18n/lab.ts). Their names are signs and stay as they are (src/view/lab/sponsorArt.ts).

export const WORDS = {
  // G08
  what: 'Money piles up here while you are away, and contracts pay for the things you do anyway.',
  first: 'Take the money, then race. A finished contract pays by itself.',
  idle: 'Sponsor money',
  perHour: '{n} an hour',
  full: 'The purse is full',
  fullIn: 'Full in {n} h',
  board: 'Contracts',
  left: 'New ones left today: {n}',
  tomorrow: 'The next contract comes tomorrow',
  swap: 'Swap: {n}',
  crash: 'Finish a race with {m} falls or more ×{n}',
  falls: 'Fall off {n} {n|time|times}',
  ride: 'Top 3 on the {name} ×{n}',
  iron: 'Iron crate',
  cardsOf: '{name} cards ×{n}',
  done: 'Contract done!',
  rep: 'Reputation {n} / {m}',
  repUp: '{name}: reputation {n}',
  face: 'The face of {name}',
  signs: 'Signs at {c}',
  them: 'The sponsors',
  perk: 'Every level of reputation: +{n}% sponsor money',
  s0: 'Holds for most of the race.',
  s1: 'Louder on the outside.',
  s2: 'We read your claim. We laughed.',
  s3: 'The noodles that stay down.',
  s4: 'Always one left over.',
  s5: 'Land wherever you like.',
};

export type SponsorKey = keyof typeof WORDS;
