// A full disk, a locked one, one that cannot be listed, and every way Playgama's verify endpoint can fail (§3.3.269,
// criterion 3), while two people race.
import { rideDaily } from '../dailyRide.ts';
import { kept } from './load.mjs';
import { at, batch, buy, finished, good, lateness, mb, Server, sleep, TOKEN, until, upstream } from './net.mjs';

const DAY = Math.floor(Date.now() / 86_400_000);
const keyed = { headers: { authorization: `Bearer ${TOKEN}` } };

/** What Playgama's end does, by the order asked about. */
const MOODS = {
  silent: () => {},
  broken: (res) => res.writeHead(500).end('{"success":false}'),
  page: (res) => res.writeHead(200, { 'content-type': 'text/html' }).end('<html>maintenance</html>'),
  empty: (res) => res.writeHead(200).end('null'),
  hangup: (res) => res.destroy(),
  half: (res) => {
    res.writeHead(200, { 'content-length': '100' });
    res.write('{"success":');
  },
  // An answer without end, as fast as it is taken.
  endless: (res) => {
    const more = () => {
      while (!res.destroyed && res.write(Buffer.alloc(1 << 20, 'x')));
    };
    res.writeHead(200);
    res.on('drain', more);
    more();
  },
};

async function failing(f, server) {
  const run = rideDaily(DAY, 0.8);
  const sent = [];
  let n = 0;
  const write = async (evs) => {
    const r = await server.http('/c', { body: batch('disk', ++n, evs) });
    if (r.status === 204) sent.push(`disk/${n}/${evs}`);
    return r.status;
  };
  const all = async (who) =>
    [
      await write(12),
      (await server.http('/iap', { body: buy(who, `${who}-order`), addr: `192.0.2.${50 + n}` })).status,
      (await server.http('/g', { body: { uid: who, g: run }, addr: `192.0.2.${50 + n}` })).status,
      (await server.http('/forget', { body: { uid: `drillplayer${who}` }, addr: `192.0.2.${50 + n}` })).status,
    ].join();
  const list = async () => (await server.http('/days', keyed)).status;

  const before = await all('a');
  for (const [fault, said] of [
    ['full', 'a full disk'],
    ['locked', 'a locked folder'],
    ['gone', 'a folder that cannot be listed'],
  ]) {
    await server.ask({ fault });
    const during = await all('b');
    const others = [(await server.http('/config')).status, await list()];
    if (!(await server.ask())) {
      f.check(`the server lives through ${said}`, false, server.log.match(/.*Error.*/)?.[0]);
      await server.start();
    } else
      f.check(
        `${said} is a 5xx to every write`,
        during.split(',').every((x) => x >= 500),
        `${during}; /config ${others[0]}, /days ${others[1]}`,
      );
    await server.ask({ fault: '' });
    const after = await all(`c${fault}`);
    f.check(`it writes again after ${said}`, after === before, after);
  }
  const k = kept(server, sent);
  f.check(
    'no batch answered 204 is lost to a line cut short before it',
    !k.missing && !k.twice,
    `${sent.length} sent, ${k.missing} missing, ${k.unreadable} cut short`,
  );
  // Each order claimed right after a failed one, asked for by someone else once the server has forgotten all it held.
  await server.stop();
  await server.start();
  const again = [];
  for (const who of ['a', 'cfull', 'clocked', 'cgone'])
    again.push(
      JSON.parse((await server.http('/iap', { body: buy('thief', `${who}-order`), addr: '192.0.2.90' })).text).v,
    );
  f.check(
    'a claimed order is still known after a restart',
    again.every((v) => v === 'used'),
    again.join(),
  );
}

async function moods(f, up) {
  const server = await new Server({ env: { IAP_VERIFY_URL: up.url } }).start();
  try {
    const room = await server.room(['192.0.2.10', '192.0.2.11'], { endAt: 240 });
    await server.ask({ gc: true, fresh: true });
    const names = Object.keys(MOODS);
    const asked = Promise.all(
      names.map((m, i) => server.http('/iap', { body: buy('u', m), addr: `192.0.2.${20 + i}` })),
    );
    const beside = [];
    for (let i = 0; i < 40; i++) {
      beside.push((await server.http('/config')).ms);
      await sleep(100);
    }
    const r = await asked;
    const wrong = names.filter((_, i) => !/"late"/.test(r[i].text) || r[i].ms > 8_000);
    f.check(
      'whatever Playgama does, the player hears "later" within 8 s',
      !wrong.length,
      names.map((m, i) => `${m} ${r[i].text.slice(0, 12)} ${(r[i].ms / 1000).toFixed(1)} s`).join(', '),
    );
    f.check(
      'and nobody else waits',
      at(beside, 0.95) < 250,
      `p95 ${at(beside, 0.95).toFixed(0)}, worst ${at(beside, 1).toFixed(0)} ms`,
    );
    const m = await server.ask();
    f.check('and an answer without end is not held in memory', mb(m.top) <= 128, `at most ${mb(m.top)} MB`);
    await until(() => room.every((c) => c.bot.over), 15_000);
    f.check(
      'the race beside it finishes',
      finished(room),
      `frames at most ${at(room.flatMap(lateness), 1).toFixed(0)} ms late`,
    );
    up.close();
    const down = await server.http('/iap', { body: buy('u', 'later'), addr: '192.0.2.40' });
    f.check('nor when it is not there at all', /"late"/.test(down.text), `${down.text} ${down.ms.toFixed(0)} ms`);
  } finally {
    await server.done();
  }
}

export async function disk(f) {
  const up = await upstream((res, d) => (MOODS[d.orderId] ?? good)(res, d));
  const other = await upstream((res, d) => (MOODS[d.orderId] ?? good)(res, d));
  const server = await new Server({ env: { IAP_VERIFY_URL: up.url } }).start();
  try {
    await Promise.all([failing(f, server), moods(f, other)]);
  } finally {
    await server.done();
    up.close();
  }
}
