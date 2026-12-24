// §3.3.209 (audit item 16): how the lab's rules are fetched, and how long a race start waits for them.
import { beforeEach, expect, it, vi } from 'vitest';
import { GameFlow } from '../gameFlow';
import { parseSave } from '../meta';
import { labHook } from '../raceOpts';

const h = vi.hoisted(() => ({ asks: 0, whole: true, preload: () => Promise.resolve() }));
const block = () => null;
const fields = () => ({ lab_power: 1000, lab_held: 0 });
const run = {
  block,
  fields,
  lab: {
    preload: () => h.preload(),
    get whole() {
      return h.whole;
    },
  },
};
let net: () => Promise<unknown> = () => Promise.resolve(run);
const note = vi.hoisted(() => ({ said: [] as unknown[] }));
vi.mock('../view/loadNote', () => ({ loadNote: (...a: unknown[]) => note.said.push(a), noteOff: () => {} }));
vi.mock('../i18n/late', () => ({
  withLate: (f: unknown) => f,
  loadLate: () => Promise.resolve(),
  tl: (k: string) => k,
}));
const cold = vi.hoisted(() => new Map<string, object>());
vi.mock('../lazy', () => ({
  cold,
  load: () => {
    h.asks++;
    return net();
  },
}));

async function over(races = 60, reborn = 0) {
  vi.resetModules(); // the fetch under way is the module's
  const { OverScreens } = await import('./overScreens');
  const hook = (await import('../raceOpts')).labHook;
  const save = parseSave(JSON.stringify({ v: 7, races, reborn }));
  return { o: new OverScreens({ flow: new GameFlow(), save: () => save } as never), hook };
}
const settled = async (p: Promise<void> | null) => {
  let yes = false;
  void p?.then(() => (yes = true));
  await vi.advanceTimersByTimeAsync(0);
  return yes;
};

beforeEach(() => {
  h.asks = 0;
  note.said = [];
  h.whole = true;
  h.preload = () => Promise.resolve();
  net = () => Promise.resolve(run);
  labHook.block = undefined;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

it('a player the lab does not count for yet waits for nothing, and asks for nothing', async () => {
  const { o } = await over(3);
  expect(o.rules()).toBeNull();
  expect(h.asks).toBe(0);
});

it('waits until every department has its rules in, one fetch for all who ask, and then never again', async () => {
  const { o, hook } = await over();
  let here = () => {};
  h.preload = () => new Promise<void>((r) => (here = r));
  o.lab();
  await vi.advanceTimersByTimeAsync(200);
  const p = o.rules();
  expect(await settled(p)).toBe(false);
  expect(hook.block).toBeUndefined();
  here();
  expect(await settled(p)).toBe(true);
  expect(h.asks).toBe(1);
  expect([hook.block, hook.fields]).toEqual([block, fields]);
  expect(o.rules()).toBeNull();
});

it('a chunk that fails lets the start go at once, and is asked for again at the next', async () => {
  const { o, hook } = await over();
  net = () => Promise.resolve(null); // src/lazy.ts: never rejects
  expect(await settled(o.rules())).toBe(true);
  expect(hook.block).toBeUndefined();
  net = () => Promise.resolve(run);
  expect(await settled(o.rules())).toBe(true);
  expect(hook.block).toBe(block);
});

it('a department that failed leaves the hook empty, so a race never goes on half the rules unmarked', async () => {
  const { o, hook } = await over();
  h.whole = false;
  await settled(o.rules());
  expect(hook.block).toBeUndefined();
  h.whole = true;
  await settled(o.rules());
  expect(hook.block).toBe(block);
});

it('a stalled fetch is waited for once, four seconds, and its rules still count when they come', async () => {
  const { o, hook } = await over();
  let here = (_: unknown) => {};
  net = () => new Promise((r) => (here = r));
  const p = o.rules();
  await vi.advanceTimersByTimeAsync(3900);
  expect(await settled(p)).toBe(false);
  await vi.advanceTimersByTimeAsync(200);
  expect(await settled(p)).toBe(true);
  expect(o.rules()).toBeNull(); // the next race does not sit through it again
  here(run);
  await vi.advanceTimersByTimeAsync(0);
  expect(hook.block).toBe(block);
});

it('above class D each start asks anew and waits its fill, and without them there is no race (§3.3.216)', async () => {
  const { o, hook } = await over(60, 1);
  net = () => new Promise(() => {});
  const again = () => {};
  for (const _ of [1, 2]) {
    cold.set('lab', {}).set('labRules', {});
    const p = o.rules();
    expect([p === null, cold.size]).toEqual([false, 0]);
    await vi.advanceTimersByTimeAsync(3900);
    expect(await settled(p)).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(await settled(p)).toBe(true);
    expect(o.short(again)).toBe(true);
  }
  expect(note.said).toEqual([
    [again, 'labShort'],
    [again, 'labShort'],
  ]);
  hook.block = block;
  expect(o.short(again)).toBe(false);
});

it('class D races without them as before, and nobody hears of a lab that is not open', async () => {
  expect((await over(60, 0)).o.short(() => {})).toBe(false);
  expect((await over(3, 1)).o.short(() => {})).toBe(false);
  expect(note.said).toEqual([]);
});
