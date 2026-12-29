// Restarts, lost connections and rooms that stay (§3.3.269, criterion 4). The grace and the ping are shortened where the
// real minute would only be waited out; what is measured is the same code.
import { Bot } from '../../server/mpBot.ts';
import { finished, frame, mb, Server, sleep, until, upgrade } from './net.mjs';

const seatNews = (c, state) => c.bot.got.some((m) => m.type === 'seat' && m.state === state);

/** Take the seat of `c` back on a new socket, from the last tick it saw. */
async function back(server, c, addr, last = c.bot.tick) {
  const n = await server.socket(c.bot, addr);
  c.bot.send({ type: 'resume', code: c.bot.code || c.code, key: c.bot.start.key, last });
  return n;
}

async function restarts(f) {
  const server = await new Server().start();
  try {
    const room = await server.room(['192.0.2.1', '192.0.2.2'], { endAt: 9_000 });
    const lobby = await server.socket(new Bot(), '192.0.2.3');
    lobby.bot.send({ type: 'create' });
    const idle = await server.socket(new Bot(), '192.0.2.4');
    const half = server.raw('POST /c HTTP/1.1\r\nhost: x\r\ncontent-length: 50\r\n\r\n{', { ms: 9_000 });
    await until(() => lobby.bot.code);
    const ms = await server.stop();
    const codes = await Promise.race([Promise.all([...room, lobby, idle].map((c) => c.closed)), sleep(3_000)]);
    f.check(
      'a restart tells every socket 1012 and is done in 5 s',
      codes?.every((c) => c === 1012) && server.exit === 0 && ms <= 5_500,
      `${codes}, exit ${server.exit}, ${ms} ms with half a request open`,
    );
    await half;

    await server.start();
    const two = await server.room(['192.0.2.1', '192.0.2.2'], { endAt: 9_000 });
    await until(() => two[0].bot.tick > 60);
    await server.kill();
    await Promise.all(two.map((c) => c.closed));
    await server.start();
    two[1].bot.code ||= two[0].bot.code;
    const n = await back(server, two[1], '192.0.2.2');
    await until(() => n.bot.last('error'), 3_000);
    f.check(
      'after a sudden death the player hears the room is gone',
      n.bot.last('error')?.code === 'gone',
      n.bot.last('error')?.code,
    );
    const three = await server.room(['192.0.2.1', '192.0.2.2'], { endAt: 90 });
    f.check('and can race again at once', await until(() => finished(three), 10_000));
    f.check(
      'nothing thrown at a restart',
      !/Error|rejection/i.test(server.log),
      server.log.match(/.*Error.*/)?.[0] ?? '',
    );
  } finally {
    await server.done();
  }
}

async function drops(f) {
  // The real minute's grace: away for four seconds.
  const server = await new Server().start();
  const quick = await new Server({ opts: { relay: { graceMs: 1_500, pingMs: 1_000 } } }).start();
  try {
    const room = await server.room(['192.0.2.1', '192.0.2.2', '192.0.2.3'], { endAt: 300 });
    const gone = room[1];
    gone.bot.code ||= room[0].bot.code;
    await until(() => gone.bot.tick > 60);
    gone.ws.close();
    await gone.closed;
    await sleep(4_000);
    await back(server, gone, '192.0.2.2');
    await until(() => room.every((c) => c.bot.over), 10_000);
    f.check(
      'a player back within the minute finishes with the others',
      finished(room) && seatNews(room[0], 'off') && seatNews(room[0], 'back'),
    );

    const short = await quick.room(['192.0.2.1', '192.0.2.2'], { endAt: 240 });
    short[1].ws.close();
    await until(() => seatNews(short[0], 'off'));
    const t = Date.now();
    await until(() => seatNews(short[0], 'gone'), 5_000);
    const ms = Date.now() - t;
    f.check('one who does not come back loses the seat on time', Math.abs(ms - 1_500) < 300, `${ms} ms of 1500`);
    f.check('and the rest race on to the end', await until(() => short[0].bot.over?.reason === 'finish', 12_000));
    // A phone that lost its signal: it never closes, it only stops answering the pings.
    const dead = await quick.raw([Buffer.from(upgrade(undefined, '192.0.2.9')), 50, frame(1, '{"type":"create"}')], {
      ms: 6_000,
    });
    f.check(
      'a socket that went silent is cut off within two pings',
      dead.closed && dead.ms < 3_000,
      `${dead.ms} ms of 2000`,
    );
  } finally {
    await Promise.all([server.done(), quick.done()]);
  }
}

/** The longest race there can be, everybody steering all the time, ten times as fast; and a player who lost it all. */
async function longest(f) {
  const server = await new Server({ opts: { relay: { batchMs: 3, msgPerSec: 2_000 } } }).start();
  try {
    const all = Array.from({ length: 8 }, (_, i) => `192.0.2.${i + 1}`);
    const room = await server.room(all, { endAt: 8_900 });
    const gone = room[1];
    gone.bot.code ||= room[0].bot.code;
    await until(() => gone.bot.tick > 8_000, 75_000);
    gone.ws.close();
    await gone.closed;
    gone.bot.forget();
    const n = await back(server, gone, '192.0.2.2', 0);
    let bytes = 0;
    n.ws.addEventListener('message', (e) => (bytes = Math.max(bytes, String(e.data).length)));
    await until(() => room.every((c) => c.bot.over), 30_000);
    const m = await server.ask({ gc: true });
    f.check(
      'a player who lost a whole long race gets it back',
      finished(room),
      `${gone.bot.last('resync')?.ins.length ?? 0} inputs, ${(bytes / 1048576).toFixed(2)} MB, server at most ${mb(m.top)} MB`,
    );
  } finally {
    await server.done();
  }
}

/** Rooms opened, raced and left, in rounds; what the server holds after each, once it has cleared up. */
async function churn(f, minutes) {
  const server = await new Server({ opts: { relay: { graceMs: 300, batchMs: 10 } } }).start();
  try {
    const seen = [];
    let made = 0;
    let done = 0;
    const end = Date.now() + minutes * 60_000;
    for (let round = 0; round < 6 || Date.now() < end; round++) {
      const rooms = await Promise.all(
        Array.from({ length: 50 }, (_, r) =>
          server.room(
            [0, 1, 2].map((k) => `10.${round & 255}.${r}.${k}`),
            { endAt: 90, every: 2 },
          ),
        ),
      );
      made += rooms.length;
      // A third finish; a third are left by all at once; a third lose one player and go on.
      for (const [r, room] of rooms.entries())
        if (r % 3 === 1) for (const c of room) c.ws.close();
        else if (r % 3 === 2) room[2].ws.close();
      await until(() => rooms.every((room, r) => r % 3 === 1 || room[0].bot.over), 15_000);
      done += rooms.filter((room, r) => r % 3 !== 1 && room[0].bot.over?.reason === 'finish').length;
      for (const c of rooms.flat()) c.ws.close();
      await Promise.all(rooms.flat().map((c) => c.closed));
      await sleep(500);
      seen.push(await server.ask({ gc: true }));
    }
    const last = seen.at(-1);
    const heaps = seen.map((m) => (m.heap / 1048576).toFixed(1));
    f.check(
      `${made} rooms leave no socket behind`,
      last.sockets === 0,
      `${last.sockets} sockets, ${last.timers} timers, ${done} races finished`,
    );
    f.check(
      'nor any memory',
      last.heap - seen[1].heap < 2 * 1048576,
      `${heaps.length > 8 ? [...heaps.slice(0, 4), '…', ...heaps.slice(-3)] : heaps} MB held after each round of 50`,
    );
    f.check(
      'nor any timer',
      last.timers <= seen[0].timers,
      `${seen[0].timers} after the first round, ${last.timers} after the last`,
    );
  } finally {
    await server.done();
  }
}

export const restart = (f, { long }) => Promise.all([restarts(f), drops(f), longest(f), churn(f, long)]);
