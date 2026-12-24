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
vi.mock('../i18n/late', () => ({ withLate: (f: unknown) => f, loadLate: () => Promise.resolve(), tl: () => '' }));
vi.mock('../lazy', () => ({
  load: () => {
    h.asks++;
    return net();
  },
}));

async function over(races = 60) {
  vi.resetModules(); // the fetch under way is the module's
  const { OverScreens } = await import('./overScreens');
  const hook = (await import('../raceOpts')).labHook;
  const save = parseSave(JSON.stringify({ v: 7, races }));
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
