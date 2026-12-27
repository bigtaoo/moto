// §3.3.210: what the lobby asks for first. A career older than the lab finds a dozen doors at once: one of them
// wears the ring and the line on top names it. After that the line says where the money goes.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeptId, Host, Step } from '../../lab/core/dept';
import type { Way } from '../../lab/core/gap';
import type { Lab } from '../../lab/core/run';
import type { Save } from '../../meta';

const h = vi.hoisted(() => ({ ways: [] as unknown[], loaded: [] as string[] }));
vi.mock('../../lab/core/gap', () => ({ gapOf: () => null, waysOf: () => h.ways }));
vi.mock('../../lab/core/power', () => ({ power: () => 1000 }));
vi.mock('../../funnel', () => ({ event: () => {} }));
vi.stubGlobal('document', { createElement: () => ({ className: '', innerHTML: '', onclick: null }) });

const { loadWords } = await import('../../i18n/lab');
const { best, marks, nextDoor, nextLine, tour } = await import('./lobbyNext');
await Promise.all([loadWords('lobby'), loadWords('core')]);

const ALL: DeptId[] = ['archive', 'box', 'mods', 'research', 'sponsor', 'licence', 'gear'];
const dots = (n: number) => () => n;
const lit = (m: ReadonlyMap<DeptId, string>) => [...m].filter(([, c]) => c).map(([id, c]) => id + c);

describe('the marks on the plates', () => {
  it('ring one door of many, the next in order, and put no dot on a door nobody has been through', () => {
    expect(lit(marks(ALL, [], dots(3)))).toEqual(['archive fresh']);
    expect(lit(marks(ALL, ['archive'], dots(0)))).toEqual(['box fresh']);
  });
  it('ring what is left once it is two at the most, as a door that a race opened', () => {
    expect(lit(marks(ALL, ALL.slice(0, 5), dots(0)))).toEqual(['licence fresh', 'gear fresh']);
  });
  it('dot what waits in a department the player knows', () => {
    const one = (id: DeptId) => (id === 'box' ? 1 : 0);
    expect(lit(marks(ALL, ALL, one))).toEqual(['box has']);
  });
});

describe('the last plate', () => {
  it('names the race that opens the next door, and is not there once all are open', () => {
    expect([4, 6, 24, 25, 59, 60, 400].map(nextDoor)).toEqual([6, 8, 25, 35, 60, 0, 0]);
  });
});

describe('the tour', () => {
  it('names the next door while most are new, and leaves after four', () => {
    expect(tour(ALL, [])).toEqual({ id: 'archive', seen: 0, all: 7 });
    expect(tour(ALL, ['archive', 'mods'])).toEqual({ id: 'box', seen: 2, all: 7 });
    expect(tour(ALL, ALL.slice(0, 4))).toBeNull();
    expect(tour(ALL.slice(0, 2), [])).toBeNull();
  });
});

const way = (id: DeptId, cost: Step['cost'], short: number, after = 1040): Way => ({
  id,
  step: { key: id, name: () => `The ${id}`, cost, add: {}, open: true },
  after,
  short,
});

describe('where the money goes', () => {
  const save = { cash: 500 } as Save;
  const go: DeptId[] = [];
  const host = { save, go: (id: DeptId) => go.push(id) } as unknown as Host;
  const lab = (doors: DeptId[]) => ({ doors: () => doors.map((id) => ({ id })) }) as unknown as Lab;
  /** Everything has been seen, so the tour is over. */
  const seen = { cash: 500, lab: { lobby: { told: [], seen: ALL } } } as unknown as Save;
  beforeEach(() => {
    h.ways = [];
    go.length = 0;
  });

  it('is a way up that cash buys today, and the first of any kind when none is', () => {
    const [data, dear, cheap] = [
      way('research', { data: 10 }, 0),
      way('gear', { cash: 900 }, 0.4),
      way('mods', { cash: 90 }, 0),
    ];
    h.ways = [data, cheap, dear];
    expect(best(lab(ALL), save, 1)).toBe(cheap);
    h.ways = [data, dear];
    expect(best(lab(ALL), save, 1)).toBe(data);
    h.ways = [];
    expect(best(lab(ALL), save, 1)).toBeNull();
  });

  it('is the most power for the cash, not the cheapest; of two alike the cheaper; never one out of reach', () => {
    const cheap = way('mods', { cash: 100 }, 0, 1001);
    const worth = way('gear', { cash: 200, data: 5 }, 0, 1030);
    const same = way('licence', { cash: 400 }, 0, 1060);
    const far = way('research', { cash: 600 }, 0.2, 1900);
    h.ways = [cheap, worth, same, far];
    expect(best(lab(ALL), save, 1)).toBe(worth);
  });

  it('says the step, the power it leads to and the price, and a tap goes to the department', async () => {
    h.ways = [way('mods', { cash: 90 }, 0)];
    const el = await nextLine(lab(ALL), { ...host, save: seen }, 1);
    for (const s of ['The mods', '1,000 → 1,040', '$90']) expect(el?.innerHTML).toContain(s);
    el?.onclick?.({} as never);
    expect(go).toEqual(['mods']);
  });

  it('has no line when there is nothing to buy', async () => {
    expect(await nextLine(lab(ALL), { ...host, save: seen }, 1)).toBeNull();
  });
});
