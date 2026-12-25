// §3.3.216: the late words a race itself says, once more in English, for when neither the player's language nor
// English comes. They travel with the crash lab (src/lab/core/run.ts), without which there is no race that says them.
// late.net.test.ts holds them to en.career.ts.

import type { LateTable } from './en.late';

export const SPARE = {
  ruleHouse: 'House rule: {name}',
  ruleTwin: 'Two bosses: ${n} bounty each',
  ruleRain: 'Rain: mind the puddles',
  ruleNight: 'Night: gangs in pairs',
  ruleWrong: 'Wrong way: red cars head-on',
  intoBag: 'TRIPPED ON YOUR LUGGAGE! +${n}',
  intoLift: 'INTO THE FORKLIFT! +${n}',
  intoPuddle: 'INTO THE PUDDLE! +${n}',
  intoTug: 'INTO THE BAGGAGE! +${n}',
  intoSled: 'INTO THE SLED! +${n}',
  intoWrong: 'HEAD-ON! +${n}',
  crashLift: 'FORKLIFT!',
  crashPuddle: 'AQUAPLANED!',
  crashTug: 'BAGGAGE TRAIN!',
  crashSled: 'TEST SLED!',
  crashWrong: 'HEAD-ON!',
  cartHit: 'TROLLEYS!',
  cupHit: 'TEACUP SPIN!',
} satisfies Partial<LateTable>;
