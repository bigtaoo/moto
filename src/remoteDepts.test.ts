import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAMES } from '../scripts/remote-check';
import { loadWords } from './i18n/lab';
import { loadLate } from './i18n/late';
import { GEAR } from './i18n/talk.en';
import type { DeptId } from './lab/core/dept';
import { openDept } from './lab/core/open';
import { waysOf } from './lab/core/gap';
import { power } from './lab/core/power';
import { SHELLS } from './lab/core/registry';
import { lab, type LabEnd } from './lab/core/run';
import { allRules } from './lab/testRules';
import { parseSave, type Save } from './meta';
import { DEPT_AT } from './opens';
import { setRemote } from './remote';

// P13, part two: a department switched off from our own server has no way in and is spoken of nowhere, and everything it
// gave stays and goes on counting: the save is the one it would have been.

vi.mock('./meta', async (orig) => ({ ...(await orig<typeof import('./meta')>()), storeSave: () => {} }));
const { nextDoor } = await import('./view/lab/lobbyNext');
const { newsBody } = await import('./view/lab/newsPage');
const { makeRows } = await import('./view/lab/rows');
const { titleInfo } = await import('./view/title');
const { Garage } = await import('./view/garageScreen');

const NOW = Date.UTC(2026, 11, 28, 12);
const DEPTS = NAMES.depts as DeptId[];
const off = (...ids: DeptId[]): void =>
  setRemote({ ads: new Map(), products: new Map(), depts: new Map(ids.map((id) => [id, false])), events: new Map() });

/** A long career with every door open and something in every department. */
const career = (more: object = {}): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      uid: 'someone',
      races: 400,
      played: 400,
      reborn: 2,
      cash: 1e9,
      lab: { core: { played: 400, data: 1e6, cards: { r0: 500, w0: 500, m0: 500 } } },
      ...more,
    }),
  );
const race = (s: Save, i: number): Promise<LabEnd | null> =>
  lab.settle(s, 'cup', { w: null, falls: i % 3, paid: 5000, place: 1 + (i % 4) }, NOW + i * 3_600_000);

/** The same dice for every run. */
function dice(): void {
  let n = 12345;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    n = (n * 1103515245 + 12345) % 2147483648;
    return n / 2147483648;
  });
}

beforeAll(async () => {
  await Promise.all([allRules(), loadLate(), ...SHELLS.map((s) => loadWords(s.id))]);
});
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  setRemote(null);
});
afterEach(() => {
  setRemote(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a department switched off', () => {
  it('keeps the save as it would have been, and the power, over races in which it is off and on again', async () => {
    const run = async (id?: DeptId) => {
      dice();
      const s = career();
      const might: number[] = [];
      for (let i = 0; i < 9; i++) {
        if (id && i >= 2 && i < 6) off(id);
        else setRemote(null);
        await race(s, i);
        might.push(power(lab, s, NOW + i * 3_600_000));
      }
      // what the lobby has said of its doors is its own: it says it of this one when it is back
      const { lobby, ...rest } = s.lab as Record<string, unknown>;
      return { told: (lobby as { told: DeptId[] }).told.length, might, save: JSON.stringify({ ...s, lab: rest }) };
    };
    const never = await run();
    expect(never.might[8]).toBeGreaterThan(0);
    for (const id of DEPTS) expect(await run(id), id).toEqual(never);
  });

  it('pays the first time it opens while it is off, and is told of once it is back', async () => {
    off('sponsor');
    const s = career({ races: DEPT_AT.sponsor, played: DEPT_AT.sponsor, reborn: 0, lab: { core: { played: 7 } } });
    await race(s, 0);
    const told = () => (s.lab.lobby as unknown as { told: DeptId[] }).told;
    expect(s.lab.sponsor).toBeTruthy();
    expect(told()).not.toContain('sponsor');
    setRemote(null);
    await race(s, 1);
    expect(told()).toContain('sponsor');
  });

  it('has no plate in the lobby and lights nothing on the way there, each on its own', async () => {
    const s = career();
    lab.enter(s, NOW);
    const doors = () => lab.doors(s, NOW).map((d) => d.id);
    const all = doors();
    expect([...all].sort()).toEqual([...DEPTS].sort());
    for (const id of DEPTS) {
      off(id);
      expect(doors()).toEqual(all.filter((x) => x !== id));
    }
    off(...DEPTS);
    expect(doors()).toEqual([]);
    expect(await lab.waiting(s, NOW)).toEqual([]);
  });

  it('is not where the money is sent', () => {
    const s = career();
    lab.enter(s, NOW);
    const sells = [...new Set(waysOf(lab, s, NOW).map((x) => x.id))];
    expect(sells.length).toBeGreaterThan(1);
    for (const id of sells) {
      off(id);
      expect(waysOf(lab, s, NOW).filter((x) => x.id === id)).toEqual([]);
      expect(waysOf(lab, s, NOW).length).toBeGreaterThan(0);
    }
  });

  it('is not the next door', () => {
    expect(nextDoor(26)).toBe(DEPT_AT.tower);
    off('tower');
    expect(nextDoor(26)).toBe(DEPT_AT.league);
    off('tower', 'league', 'hunt');
    expect(nextDoor(26)).toBe(0);
  });

  it('is not in the news, neither with a button nor with the race that opens it', () => {
    for (const s of [career(), career({ races: 4, reborn: 0 })]) {
      const was = newsBody(s, GEAR);
      for (const id of DEPTS) {
        off(id);
        const now = newsBody(s, GEAR);
        expect(was).toContain(`data-news="${id}"`);
        expect(now, id).not.toContain(`data-news="${id}"`);
        expect(now, id).not.toContain(`data-go="${id}"`);
      }
      off(...DEPTS);
      expect(newsBody(s, GEAR)).not.toContain('data-go=');
      setRemote(null);
      expect(newsBody(s, GEAR)).toBe(was);
    }
  });

  it('says nothing on the results card, and the others do', async () => {
    const rowOf = (id: string) => ({
      id,
      page: id === 'core' ? undefined : () => {},
      row: async () => ({ row: draw }),
    });
    const drawn: string[] = [];
    const draw = ({ note }: { note: string }) => (drawn.push(note), null);
    const notes = ['core', 'box', 'licence'].map((id) => ({ shell: rowOf(id), note: id }));
    vi.stubGlobal('document', { createElement: () => ({ append: () => {}, childElementCount: 0 }) });
    const end = { save: career(), finish: {}, notes, changed: () => {} } as unknown as LabEnd;
    await makeRows(end);
    off('box');
    await makeRows(end);
    vi.unstubAllGlobals();
    expect(drawn).toEqual(['core', 'box', 'licence', 'core', 'licence']);
  });

  it('is not entered by a button that was up before, which goes by that tap', async () => {
    const redraw = vi.fn();
    off('archive');
    expect(await openDept('archive', career(), {} as HTMLElement, redraw)).toBe(false);
    expect(redraw).toHaveBeenCalledTimes(1);
  });
});

describe('the licence office switched off', () => {
  it('has no exam on the title card, and the exam is still due when it is back', async () => {
    const { examDue } = await import('./rebirthRule');
    const { TIERS } = await import('./sim/ladder');
    const s = career({ reborn: 0, tier: TIERS.length - 1, endless: 1 });
    if (!examDue(s)) Object.assign(s, { div: 99, endless: 99 });
    expect(examDue(s)).toBe(true);
    expect(titleInfo(s)).toContain('examgo');
    off('licence');
    expect(titleInfo(s)).not.toContain('examgo');
    expect(titleInfo(s)).toContain('morego');
    setRemote(null);
    expect(titleInfo(s)).toContain('examgo');
  });

  it('has no way in from the garage, whose card is otherwise as it was', () => {
    const drawn = (): string => {
      const card = { innerHTML: '', querySelectorAll: () => [], querySelector: () => null };
      const g = Object.create(Garage.prototype) as { draw(): void };
      Object.assign(g, { save: career(), tab: 'up', on: {}, el: { querySelector: () => card } });
      g.draw();
      return card.innerHTML;
    };
    const was = drawn();
    expect(was).toContain('rbopen');
    off('licence');
    expect(drawn()).toBe(was.replace(/<button class="rbopen">.*?<\/button>/, ''));
  });
});
