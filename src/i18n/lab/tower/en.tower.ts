// The crash tower's words (src/i18n/lab.ts).

export const WORDS = {
  // G19
  what: 'Two hundred short floors, each with its own condition. A boss waits on every tenth.',
  first: 'The first floors are open. Everyone climbs the same tower.',
  floor: 'Floor {n}',
  week: 'Extra floor {n}',
  cone: 'Throw the cone and hit a rider',
  falls: 'Falls: {n} at most',
  downs: 'Riders knocked off: {n}',
  shake: 'Shake off the security buggy',
  bat: 'Knocked off with the bat: {n}',
  push: 'Shoved into something: {n}',
  near: 'Near misses with cars: {n}',
  jump: 'Jumps: {n}',
  chain: 'KOs in one chain: {n}',
  win: 'Win the race',
  boss: 'Knock the boss off',
  top: 'Finish in the top {n}',
  asks: 'Needs',
  yours: 'You have',
  prize: 'First clear',
  crate: 'Crate at {n} stars',
  go: 'Ride',
  again: 'Ride again',
  shut: 'Clear floor {n} first',
  ok: 'Cleared!',
  no: 'Not cleared',
  leave: 'Quit a floor whenever you like. It costs nothing.',
  tenWhat: 'Ten harder floors on top of the tower, new every week.',
  tenDone: 'All ten cleared. New ones next week.',
};
export type TowerKey = keyof typeof WORDS;
