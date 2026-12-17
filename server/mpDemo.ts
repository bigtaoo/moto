// Two Node clients race one game against a running relay (T15's "two clients on this machine" check).
// Not part of the image.
//
//   PORT=8799 COLLECT_DIR=<tmp> node server/main.ts        (one terminal)
//   node server/mpDemo.ts ws://127.0.0.1:8799 [endTick]    (another)
//
// One client makes a room, the other joins it by its code, the host opens it early, and both race at
// full speed (30 Hz, a batch of FRAMES_PER_BATCH ticks every BATCH_MS) until the stand-in sim ends at `endTick` (default 450, 15 s).
// Halfway, the second client drops its socket and resumes on a new one. It exits 0 only when both saw
// the race finish on the same tick with the same hash.
import { Bot, connect } from './mpBot.ts';
import { SIM_VERSION } from './verify.gen.ts';

const base = process.argv[2] ?? 'ws://127.0.0.1:8787';
const endAt = Number(process.argv[3] ?? 450);
const url = `${base}/ws?v=${SIM_VERSION}`;
const t0 = Date.now();
const log = (s: string): void => console.log(`${((Date.now() - t0) / 1000).toFixed(2)}s  ${s}`);
const until = async (what: () => boolean, ms = 60_000): Promise<void> => {
  const end = Date.now() + ms;
  while (!what()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 10));
  }
};

const a = new Bot({ endAt });
const b = new Bot({ endAt });
await connect(url, a);
const cb = await connect(url, b);
a.send({ type: 'create' });
await until(() => a.code !== '');
log(`A made room ${a.code}`);
b.send({ type: 'join', code: a.code });
await until(() => (a.last('lobby')?.tags.length ?? 0) === 2);
log(`B joined; A is host: ${a.last('lobby')?.host}; opens on its own in ${a.last('lobby')?.startsIn} ms`);
a.send({ type: 'go' });
await until(() => a.start !== null && b.start !== null);
log(`started: seed ${a.start?.seed}, A seat ${a.start?.seat}, B seat ${b.start?.seat}, humans ${a.start?.humans}`);

await until(() => b.tick >= endAt / 2);
const last = b.tick;
cb.ws.close();
log(`B dropped at tick ${last}`);
await until(() => a.last('seat')?.state === 'off');
log(`A told: seat ${a.last('seat')?.seat} off; A keeps racing at tick ${a.tick}`);
await new Promise((r) => setTimeout(r, 1_000));
await connect(url, b);
b.send({ type: 'resume', code: a.code, key: b.start?.key ?? '', last });
await until(() => b.last('resync') !== undefined);
log(`B resumed: ${b.last('resync')?.ins.length} inputs replayed, now at tick ${b.tick} (A at ${a.tick})`);

await until(() => a.over !== undefined && b.over !== undefined);
const frames = a.got.filter((m) => m.type === 'frames');
log(`over: A ${JSON.stringify(a.over)}, B ${JSON.stringify(b.over)}`);
log(
  `${frames.length} batches to A, ${frames.reduce((n, m) => n + (m.type === 'frames' ? m.ins.length : 0), 0)} inputs`,
);
for (const [tick, h] of a.hashes) log(`hash @${tick}: A ${h}  B ${b.hashes.get(tick)}`);
const ok = a.over?.reason === 'finish' && b.over?.reason === 'finish' && a.hash === b.hash;
log(ok ? 'OK: both finished with one hash' : 'FAILED');
process.exit(ok ? 0 : 1);
