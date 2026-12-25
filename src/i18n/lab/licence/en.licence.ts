// The licence office's words (src/i18n/lab.ts).

export const WORDS = {
  // G10
  what: 'Every class pays more and brings stronger rivals.',
  first: 'Win the last season of your class, then one exam race takes you up.',
  exam: 'Exam: {c}',
  examIs: 'One race against an examiner from that class. Finish ahead of them to pass.',
  when: 'First win this season title: {tier}',
  fair: 'Recommended power: {n}',
  yours: 'Yours: {n}',
  drop: 'This drops the cup you have begun.',
  sit: 'Take the exam',
  next: 'Your next race is the exam.',
  nextSkip: 'Your next race decides the whole cup.',
  off: 'Call it off',
  passed: 'Exam passed: {c}',
  take: 'Take the new licence',
  stay: 'No rush. The pass does not expire.',
  keep: 'You keep',
  rides: 'Rides: {n}',
  labKeep: 'The whole crash lab',
  looks: 'Looks, titles, achievements',
  again: 'Starts over: the season and the three upgrades',
  layers: 'New research layers: {a}–{b}',
  safe: 'A safe to open',
  skip: 'Cup in one race',
  skipIs: 'One race for the whole cup. First place wins it and {n}% of the bonus. If you miss, you lose nothing.',
  skipGo: 'Race for the cup',
  skipAt: 'Power needed: {n}',
  skipWhen: 'Open again after this cup.',
  held: 'For now your rivals are weaker than your class. From power {n} you meet your own. Your pay stays the same.',
  top: 'The highest class. Every endless level makes rivals {n}% stronger.',
  done: 'Promoted!',
  rowFail: 'Exam failed. Try again any time.',
  rowSkip: 'You are strong enough to win a cup in one race.',
  rowWon: 'Cup won in one race!',
  rowLost: 'Not first. The cup is still open to you.',
  open: 'Open',
  // S11 (§3.3.211)
  skipFar: 'Only at the furthest division you have reached.',
  // S217
  ifFail: 'Failing costs nothing more: no fee, and you can sit it again right away.',
  // S220
  piece: 'A fine piece of gear for the weakest slot',
};

export type LicenceKey = keyof typeof WORDS;
