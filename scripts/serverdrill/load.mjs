// Many at once (§3.3.269, criterion 1): the real server with its real limits, 200 addresses writing and reading, 200
// people in 50 rooms, four of them behind one address, and one address that will not stop.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { rideDaily } from '../dailyRide.ts';
import { at, batch, buy, finished, good, lateness, mb, Server, sleep, upstream } from './net.mjs';
import { SIM_VERSION } from '../../server/verify.gen.ts';

const DAY = Math.floor(Date.now() / 86_400_000);
const addr = (i, net = 1) => `10.${net}.${i >> 8}.${i & 255}`;

/** What of the 204s the day files hold: how many are missing, twice there, or cannot be read. */
export function kept(server, sent) {
  const seen = new Map();
  let unreadable = 0;
  for (const day of [DAY - 1, DAY, DAY + 1]) {
    const file = join(server.dir, `events-${new Date(day * 86_400_000).toISOString().slice(0, 10)}.ndjson`);
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
      try {
        const { sid, n, evs } = JSON.parse(line);
        seen.set(`${sid}/${n}/${evs.length}`, (seen.get(`${sid}/${n}/${evs.length}`) ?? 0) + 1);
      } catch {
        unreadable++;
      }
    }
  }
  const missing = sent.filter((k) => !seen.has(k)).length;
  const twice = [...seen.values()].filter((n) => n > 1).length;
  return {
    missing,
    twice,
    unreadable,
    extra: seen.size - (sent.length - missing),
    ok: !missing && !twice && !unreadable,
  };
}

export async function load(f, { seconds = 15, people = 200, rooms = 50 } = {}) {
  const runs = [0.8, 0.6, 0.4].map((skill) => rideDaily(DAY, skill));
  const up = await upstream((res, d) => setTimeout(() => good(res, d), 300)); // Playgama takes its time
  const server = await new Server({ env: { IAP_VERIFY_URL: up.url } }).start();
  const idle = await server.ask({ gc: true, fresh: true });
  try {
    const endAt = seconds * 30;
    // Four at one address, in one room; the other rooms have an address a head.
    const home = '203.0.113.7';
    const racing = [];
    for (let r = 0; r < rooms; r += 10) {
      const some = Array.from({ length: Math.min(10, rooms - r) }, (_, i) =>
        server.room(
          Array.from({ length: 4 }, (_, k) => (r + i === 0 ? home : addr((r + i) * 4 + k, 2))),
          { endAt },
        ),
      );
      racing.push(...(await Promise.all(some)));
    }
    const sent = [];
    const answers = { c: [], g: [], iap: [], home: [], loud: [] };
    const write = async (sid, n, from, list, evs) => {
      const r = await server.http('/c', { body: batch(sid, n, evs), addr: from });
      list.push(r);
      if (r.status === 204) sent.push(`${sid}/${n}/${evs ?? 12}`);
    };
    const jobs = [];
    const from = Date.now();
    for (let i = 0; i < people; i++) {
      jobs.push(
        (async () => {
          await sleep((i * 1000) / people);
          for (let n = 0; Date.now() - from < seconds * 1000; n++) {
            await write(`p${i}`, n, addr(i), answers.c);
            if (n % 5 === 0)
              answers.g.push(await server.http(`/g?v=${SIM_VERSION}&day=${DAY}&near=0`, { addr: addr(i) }));
            // as many checks and replays as the whole server allows in a minute, less a few for the four at home
            if (n === 1 && i < 50)
              answers.iap.push(await server.http('/iap', { body: buy(`u${i}`, `o${i}`), addr: addr(i) }));
            if (n === 2 && i < 24)
              answers.g.push(await server.http('/g', { body: { uid: `u${i}`, g: runs[i % 3] }, addr: addr(i) }));
            await sleep(1000);
          }
        })(),
      );
    }
    for (let k = 0; k < 4; k++) {
      jobs.push(
        (async () => {
          for (let n = 0; Date.now() - from < seconds * 1000; n++) {
            await write(`home${k}`, n, home, answers.home, n === 0 ? 100 : 24); // the first after an outage is a full one
            answers.home.push(await server.http(`/g?v=${SIM_VERSION}&day=${DAY}&near=0`, { addr: home }));
            if (n === 0) answers.home.push(await server.http('/iap', { body: buy(`h${k}`, `h${k}`), addr: home }));
            if (n === 0)
              answers.home.push(await server.http('/g', { body: { uid: `h${k}`, g: runs[k % 3] }, addr: home }));
            answers.home.push(await server.http('/config', { addr: home }));
            await sleep(5_000); // src/collect.ts sends every five seconds
          }
        })(),
      );
    }
    jobs.push(
      (async () => {
        for (let n = 0; n < 400; n++) await write('loud', n, '198.51.100.99', answers.loud, 1);
      })(),
    );
    await Promise.all(jobs);
    await sleep(2_000);
    const busy = await server.ask();

    const k = kept(server, sent);
    f.check(
      'every batch answered 204 is in the file once',
      k.ok && !k.extra,
      `${sent.length} sent, ${k.missing} missing, ${k.twice} twice, ${k.unreadable} unreadable`,
    );
    const no = (list) =>
      list.filter((r) => r.status === 0 || r.status >= 400).map((r) => `${r.status} ${r.text.trim()}`);
    const refused = [...no(answers.c), ...no(answers.g), ...no(answers.iap)];
    f.check(
      'nobody with ordinary use is refused',
      !refused.length,
      `${answers.c.length + answers.g.length + answers.iap.length} asked, ${refused.length} refused ${refused.slice(0, 3)}`,
    );
    f.check(
      'four behind one address are not refused',
      !no(answers.home).length,
      `${answers.home.length} asked ${no(answers.home).slice(0, 3)}`,
    );
    const loud = answers.loud.filter((r) => r.status === 429).length;
    f.check('the loud address is held to 240 a minute', loud === 160, `${loud} of 400 refused`);
    const ms = answers.c.map((r) => r.ms);
    f.check(
      'telemetry p99 under 250 ms',
      at(ms, 0.99) < 250,
      `p50 ${at(ms, 0.5).toFixed(1)}, p99 ${at(ms, 0.99).toFixed(1)}, worst ${at(ms, 1).toFixed(0)} ms`,
    );
    const done = racing.filter(finished).length;
    f.check('every race finishes with one state', done === rooms, `${done} of ${rooms} rooms, ${rooms * 4} people`);
    const late = racing.flat().flatMap(lateness);
    const over = late.filter((x) => x > 250).length / late.length;
    f.check(
      'under 1% of frames 250 ms late',
      over < 0.01,
      `p50 ${at(late, 0.5).toFixed(0)}, p99 ${at(late, 0.99).toFixed(0)}, worst ${at(late, 1).toFixed(0)} ms, ${(over * 100).toFixed(2)}% over`,
    );
    f.check(
      'memory within the container’s 128 MB',
      mb(busy.top) <= 128,
      `idle ${mb(idle.rss)}, at most ${mb(busy.top)} MB; the loop at most ${busy.late.max.toFixed(0)} ms late`,
    );
    f.check('nothing thrown', server.alive && !/Error/.test(server.log), server.log.match(/.*Error.*/)?.[0] ?? '');
    for (const c of racing.flat()) c.ws.close();
  } finally {
    await server.done();
    up.close();
  }
}
