// Bad input of every kind (§3.3.269, criterion 2) while three people race: the race must end as if nothing had happened,
// and every one of these must get an answer or be cut off.
import {
  closeCode,
  finished,
  frame,
  good,
  lateness,
  at,
  buy,
  Server,
  sleep,
  until,
  upgrade,
  upstream,
  batch,
} from './net.mjs';
import { Bot } from '../../server/mpBot.ts';
import { SIM_VERSION } from '../../server/verify.gen.ts';

const req = (line, head = '', body = '') => Buffer.from(`${line} HTTP/1.1\r\nhost: x\r\n${head}\r\n${body}`, 'latin1');
const sized = (path, body, addr) =>
  req(`POST ${path}`, `content-length: ${body.length}\r\nconnection: close\r\ncf-connecting-ip: ${addr}\r\n`, body);
const status = (r) => Number(/^HTTP\/1\.1 (\d+)/.exec(r.got)?.[1] ?? 0);

/** What a request line, a header or a body can be: each with the answers that will do (0: cut off without one). */
const REQUESTS = {
  'GET //': [req('GET //'), 404],
  'GET http://': [req('GET http://'), 400],
  'GET //a:99999/': [req('GET //a:99999/'), 404],
  'POST // with a body': [req('POST //', 'content-length: 2\r\n', '{}'), 404],
  'an upgrade to //': [Buffer.from(upgrade('//')), 404],
  'an upgrade to http://': [Buffer.from(upgrade('http://')), 400],
  'an upgrade elsewhere': [Buffer.from(upgrade('/c')), 404],
  'an upgrade without a version': [Buffer.from(upgrade('/ws')), 400],
  'an upgrade with a bad key': [Buffer.from(upgrade().replace(/key: .*/, 'key: x')), 400],
  'not HTTP at all': [Buffer.from([0x16, 3, 1, 2, 0, 1, 0, 1, 0xfc, 3, 3, 0, 0xff]), 400],
  'a header of 40 KB': [req('GET /', `x: ${'a'.repeat(40_000)}\r\n`), 431],
  'a length below zero': [req('POST /c', 'content-length: -5\r\n', '{}'), 400],
  'two lengths': [req('POST /c', 'content-length: 2\r\ncontent-length: 9\r\n', '{}'), 400],
  'a length and chunks': [req('POST /c', 'content-length: 2\r\ntransfer-encoding: chunked\r\n', '0\r\n\r\n'), 400],
  'an origin that is not one': [req('GET /config', 'origin: \xe9\xff\r\nconnection: close\r\n'), 200],
  'a path of bad percents': [req('GET /%ff%zz', 'connection: close\r\n'), 404],
  'a method nobody has': [req('BREW /c'), 400],
  CONNECT: [req('CONNECT a:1'), 0],
  'a country that is not one': [sized('/c', JSON.stringify(batch('bad', 1)), '192.0.2.40'), 204],
};
const deep = '['.repeat(30_000);
const BODIES = [
  ['', 400],
  ['null', 400],
  ['[]', 400],
  ['{"sid":', 400],
  ['\xff\xfe\x00', 400],
  [deep, [400, 413]],
  ['{"__proto__":{"sid":"a"},"uid":{"toString":1},"p":[],"g":5}', 400],
  [JSON.stringify({ sid: 'a', v: '1', n: 1, t: 1, evs: [null, 1, { e: 'A B' }, { e: 'x', i: 'x' }] }), 400],
  ['x'.repeat(70_000), 413],
];
const FRAMES = {
  'not masked': [frame(1, '{"type":"list"}', { bare: true }), 1002],
  'a continuation of nothing': [frame(0, 'x'), 1002],
  'a part of a message': [frame(1, 'x', { fin: false }), 1002],
  'an opcode nobody has': [frame(3, 'x'), 1002],
  binary: [frame(2, 'x'), 1003],
  'not UTF-8': [frame(1, Buffer.from([0xff, 0xfe])), 1007],
  'one byte over the size': [frame(1, 'x'.repeat(257)), 1009],
  'a length of 2^62': [frame(1, 'x', { len: 2 ** 62 }), 1009],
  'a ping too long': [frame(9, 'x'.repeat(126)), 1009],
};
const N = 2 ** 31;
/** Messages out of turn. None may cost anything but an error: the socket is asked for the list after, and must answer. */
const TURNS = [
  ['in', { type: 'in', tx: 5, steer: 5, bits: 0 }],
  ['hash', { type: 'hash', tick: 150, h: 'deadbeef' }],
  ['done', { type: 'done', tick: N, h: 'deadbeef' }],
  ['go', { type: 'go' }],
  ['leave twice', { type: 'leave' }, { type: 'leave' }],
  ['resume of nothing', { type: 'resume', code: '000000', key: 'f'.repeat(32), last: 0 }],
  ['join of nothing', { type: 'join', code: '000000' }],
  ['create twice, go twice', { type: 'create' }, { type: 'create' }, { type: 'quick' }, { type: 'go' }, { type: 'go' }],
  ['numbers that are none', { type: 'in', tx: 1e308, steer: null, bits: -1 }, { type: 'hash', tick: -1, h: '' }],
];

async function sockets(f, server) {
  const wrong = [];
  let i = 0;
  await Promise.all(
    Object.entries(FRAMES).map(async ([what, [bytes, want]]) => {
      const r = await server.raw([Buffer.from(upgrade(undefined, `192.0.2.${100 + i++}`)), 50, bytes]);
      if (closeCode(r) !== want || !r.closed) wrong.push(`${what}: ${closeCode(r)}`);
    }),
  );
  f.check('every bad WebSocket frame closes with its code', !wrong.length, wrong.join('; ') || `${i} kinds`);

  const stuck = [];
  await Promise.all(
    TURNS.map(async ([what, ...msgs], k) => {
      const c = await server.socket(new Bot({ every: 0 }), `192.0.2.${130 + k}`);
      for (const m of msgs) c.bot.send(m);
      c.bot.send({ type: 'list' });
      if (!(await until(() => c.bot.last('rooms'), 3_000))) stuck.push(what);
      c.ws.close();
    }),
  );
  f.check('messages out of turn cost an error at most', !stuck.length, stuck.join('; ') || `${TURNS.length} kinds`);

  // The two floods: messages, which are counted, and pings, which cost an answer each.
  const c = await server.socket(new Bot(), '192.0.2.150');
  for (let n = 0; n < 500; n++) c.bot.send({ type: 'list' });
  f.check(
    'a flood of messages is cut off',
    (await Promise.race([c.closed, sleep(3_000)])) === 1008,
    `closed with ${c.code}`,
  );
  const pings = Buffer.concat(Array.from({ length: 2_000 }, () => frame(9, 'x'.repeat(125))));
  const p = await server.raw(
    [Buffer.from(upgrade(undefined, '192.0.2.151')), 50, ...Array.from({ length: 50 }, () => [pings, 5]).flat()],
    { ms: 5_000 },
  );
  f.check(
    'a flood of pings is cut off',
    p.closed && closeCode(p) === 1008,
    `${p.closed ? `closed with ${closeCode(p)}` : 'still open'} after 100 000 pings`,
  );
}

/** Someone who tries to take a seat that is not theirs, and someone who takes their own back again and again. */
async function seats(f, server) {
  const room = await server.room(['192.0.2.160', '192.0.2.161'], { endAt: 240 });
  const code = room[0].bot.code;
  const thief = await server.socket(new Bot(), '192.0.2.162');
  for (const key of ['f'.repeat(32), '0'.repeat(32)]) thief.bot.send({ type: 'resume', code, key, last: 0 });
  thief.bot.send({ type: 'join', code });
  await until(() => thief.bot.got.length >= 3, 3_000);
  const said = thief.bot.got.map((m) => m.code ?? m.type).join(', ');
  const again = await server.socket(new Bot({ endAt: 240, every: 1 }), '192.0.2.161');
  const { key } = room[1].bot.start;
  for (let n = 0; n < 20; n++) again.bot.send({ type: 'resume', code, key, last: 0 });
  const old = await Promise.race([room[1].closed, sleep(3_000)]);
  await until(() => finished([room[0], again]), 15_000);
  f.check('a seat is given back only for its key', said === 'nope, nope, started', said);
  f.check(
    'a seat taken back 20 times over still finishes',
    old === 4001 && finished([room[0], again]),
    `old socket closed with ${old}`,
  );
}

async function tills(f, server) {
  // One order, twenty buyers at once, each at an address of their own; then the winner again.
  const all = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      server.http('/iap', { body: buy(`t${i}`, 'same'), addr: `192.0.2.${170 + i}` }),
    ),
  );
  const v = all.map((r) => (r.status === 200 ? JSON.parse(r.text).v : r.status));
  const winner = v.indexOf('ok');
  const again = await server.http('/iap', { body: buy(`t${winner}`, 'same'), addr: '192.0.2.200' });
  f.check(
    'one order serves one player, and that one again',
    v.filter((x) => x === 'ok').length === 1 && v.filter((x) => x === 'used').length === 19 && /ok/.test(again.text),
    `${v.filter((x) => x === 'ok').length} ok, ${v.filter((x) => x === 'used').length} used`,
  );
  const forged = await server.http('/iap', { body: buy('t1', 'forged'), addr: '192.0.2.201' });
  f.check('a forged order is refused', /bad/.test(forged.text), forged.text);
  const asks = [];
  for (let i = 0; i < 7; i++)
    asks.push((await server.http('/forget', { body: { uid: 'somebody' }, addr: '192.0.2.202' })).status);
  f.check(
    'a deletion asked for again and again is taken once an hour’s five are used',
    asks.join() === '202,202,202,202,202,429,429',
    asks.join(),
  );
}

export async function bad(f) {
  const up = await upstream((res, d) => {
    if (d.orderId !== 'forged') return good(res, d);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ success: false, errorMessage: 'invalid signature' }));
  });
  const server = await new Server({ env: { IAP_VERIFY_URL: up.url } }).start();
  try {
    // The slow ones first: they take the longest to be cut off.
    const slow = Promise.all([
      server.raw(req('POST /c', 'content-length: 500\r\ncf-connecting-ip: 192.0.2.30\r\n', '{"sid":'), { ms: 60_000 }),
      server.raw(
        [
          Buffer.from('POST /c HTTP/1.1\r\nhost: x\r\n'),
          ...Array.from({ length: 55 }, () => ['x: y\r\n', 1_000]).flat(),
        ],
        { ms: 60_000 },
      ),
      server.raw(Buffer.from('GET'), { ms: 60_000 }),
      server.raw([Buffer.from(upgrade(undefined, '192.0.2.31')), 50, frame(1, 'half a message').subarray(0, 9)], {
        ms: 60_000,
      }),
    ]);
    // One request at a time: what kills the server is then the one before.
    const wrong = [];
    let lost = 0;
    for (const [what, [bytes, want]] of Object.entries(REQUESTS)) {
      const r = await server.raw(bytes, { ms: 1_500 });
      if (!(await server.ask())) {
        f.check(`the server lives through ${what}`, false, server.log.match(/.*Error.*/)?.[0]);
        await server.start();
        lost++;
      } else if (status(r) !== want) wrong.push(`${what}: ${status(r)}, not ${want}`);
    }
    f.check(
      'every bad request gets its answer',
      !wrong.length,
      wrong.join('; ') || `${Object.keys(REQUESTS).length} kinds`,
    );
    const room = await server.room(['192.0.2.10', '192.0.2.11', '192.0.2.12'], { endAt: 600 });
    await server.ask({ fresh: true });

    const odd = [];
    let i = 0;
    for (const path of ['/c', '/g', '/iap', '/forget'])
      for (const [body, want] of BODIES) {
        const r = await server.raw(sized(path, body, `198.18.0.${++i}`), { ms: 3_000 });
        const over = path !== '/c' && body.length > 9_000 ? 413 : want; // /g, /iap and /forget take less than /c
        if (![over, want].flat().includes(status(r))) odd.push(`${path} ${body.slice(0, 20)}: ${status(r)}`);
      }
    f.check('every bad body gets a 4xx', !odd.length, odd.join('; ') || `${i} bodies`);
    // A body that never says how long it is, sent until the door shuts; and one that says 1 GB.
    const flood = Array.from({ length: 200 }, () => [`4000\r\n${'x'.repeat(16_384)}\r\n`, 1]).flat();
    const long = await server.raw(
      [req('POST /c', 'transfer-encoding: chunked\r\ncf-connecting-ip: 192.0.2.32\r\n'), ...flood],
      { ms: 5_000 },
    );
    const huge = await server.raw(
      req('POST /c', 'content-length: 1000000000\r\ncf-connecting-ip: 192.0.2.33\r\n', 'x'.repeat(1000)),
      { ms: 1_500 },
    );
    f.check(
      'a body without end is cut off, one of 1 GB refused',
      long.closed && [413, 429].includes(status(huge)),
      `cut after ${long.ms} ms (${long.error || status(long)}), ${status(huge)}`,
    );
    await sockets(f, server);
    await seats(f, server);
    await tills(f, server);

    await until(() => room.every((c) => c.bot.over), 25_000);
    const loop = await server.ask();
    const late = room.flatMap(lateness);
    f.check(
      'the race beside it all finishes with one state',
      finished(room),
      `frames at most ${at(late, 1).toFixed(0)} ms late, the loop ${loop?.late.max.toFixed(0)} ms`,
    );
    const r = await slow;
    f.check(
      'whoever is slow is cut off within a minute',
      !lost && r.every((x) => x.closed),
      ['body', 'headers', 'a word', 'half a frame']
        .map((w, k) => `${w} ${r[k].closed ? `${(r[k].ms / 1000).toFixed(0)} s` : 'never'}`)
        .join(', '),
    );
    f.check(
      'nothing thrown',
      server.alive && !/Error|rejection/i.test(server.log),
      server.log.match(/.*Error.*/)?.[0] ?? '',
    );
    const v = await server.http(`/g?v=${SIM_VERSION}&day=${Math.floor(Date.now() / 86_400_000)}`);
    f.check('and it serves the next one', v.status === 204);
  } finally {
    await server.done();
    up.close();
  }
}
