// T12 (§3.3.132): a bot's daily run, kept as the game keeps one (src/app/race.ts, src/app/ghostRun.ts): the
// targetX on whole centimetres, rider 0's crashes counted as falls, the ghost taken on the tick of the 'over'
// event and scored with dailyScore. src/ghostVerify.test.ts and server/ghosts.test.ts check it against the
// collector's replay; `npx tsx scripts/dailyRide.ts [day]` prints one's size and score.
import { dailyOpts, dailyScore } from '../src/dailyDay';
import { toGhost, type Ghost } from '../src/ghostCode';
import { botInput } from '../src/sim/bot';
import { Recorder } from '../src/sim/replay';
import { World } from '../src/sim/world';

export function rideDaily(day: number, skill = 0.8): Ghost {
  const opts = dailyOpts(day);
  const w = new World(structuredClone(opts));
  const rec = new Recorder(opts);
  let falls = 0;
  while (!w.over) {
    botInput(w, skill);
    if (w.input.targetX !== null) w.input.targetX = Math.round(w.input.targetX * 100) / 100 + 0;
    rec.capture(w);
    w.step();
    for (const e of w.events) if (e.type === 'crash' && e.rider === 0) falls++;
    w.events.length = 0;
  }
  const g = toGhost(rec.finish(w), dailyScore(w, falls).total);
  if (!g) throw new Error('the bot rode a row that does not pack');
  return JSON.parse(JSON.stringify(g)); // as it goes over the wire: `undefined` keys dropped
}

if (process.argv[1]?.endsWith('dailyRide.ts')) {
  const day = Number(process.argv[2] ?? Math.floor(Date.now() / 86_400_000));
  const g = rideDaily(day);
  console.log(`day ${day}: score ${g.s}, end ${g.end}, ${JSON.stringify(g).length} chars`);
}
