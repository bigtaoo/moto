import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAMES, problems } from '../scripts/remote-check';
import { setTelemetryUrl } from './collect';
import { calendar, eventOf, heldEvent, liveEvent, nextEvent } from './events';
import type { DeptId } from './lab/core/dept';
import { dayOf } from './metrics';
import { PRODUCTS } from './platformPay';
import { adOn, deptOn, eventDays, productOn, setRemote } from './remote';
import { configUrl, fetchRemote, parseRemote, TIMEOUT_MS } from './remoteLoad';
import { eventHtml } from './view/eventPage';
import { calHtml, liveHtml } from './view/liveMore';
import { parseSave } from './meta';
import { weekOf } from './weekly';

// P13: the switches from our own server. Whatever goes wrong with them, the game is the one that was built.

const DAY = 86_400_000;
const MON = Date.UTC(2026, 11, 28);
const W = weekOf(MON);
const iso = (day: number): string => new Date(day * DAY).toISOString().slice(0, 10);

/** Everything the switches are asked, over every name there is and two months of events. */
const all = (): unknown => ({
  ads: NAMES.ads.map((id) => [id, adOn(id)]),
  products: PRODUCTS.map((id) => [id, productOn(id)]),
  depts: NAMES.depts.map((id) => [id, deptOn(id as DeptId)]),
  events: calendar(dayOf(MON), 60).map((d) => d.ev),
  next: nextEvent(MON),
  live: liveEvent(MON + 6 * DAY),
});
setRemote(null);
const BUILT = all();

const FULL = {
  ads: { double_cash: false, race_end: false, box_all: true },
  products: { cash_pack_small: false },
  depts: { hunt: false },
  events: { '2026-12-28': false, '2027-01-04': { first: '2027-01-05', last: '2027-01-08' } },
};

const answer = (body: string, status = 200) => vi.fn(async () => new Response(body, { status }));

beforeEach(() => {
  setTelemetryUrl('https://collector.example/c');
  setRemote(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  setTelemetryUrl(null);
  setRemote(null);
});

describe('when the switches cannot be had, the game is the one that was built', () => {
  const same = async (): Promise<void> => {
    expect(await fetchRemote()).toBe(false);
    expect(all()).toEqual(BUILT);
  };

  it('not there: offline, refused, or no collector at all', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await same();
    for (const status of [204, 404, 500, 503]) {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(status === 204 ? null : JSON.stringify(FULL), { status })),
      );
      await same();
    }
    const asked = answer(JSON.stringify(FULL));
    vi.stubGlobal('fetch', asked);
    setTelemetryUrl('');
    expect(configUrl()).toBe('');
    await same();
    vi.stubGlobal('fetch', undefined);
    setTelemetryUrl('https://collector.example/c');
    await same();
    expect(asked).not.toHaveBeenCalled();
  });

  it('too slow: no answer in two seconds, or an answer whose body does not come', async () => {
    vi.useFakeTimers();
    const never = new Promise<never>(() => {});
    const stalled = { status: 200, json: () => never } as unknown as Response;
    for (const f of [() => never, async () => stalled]) {
      let signal: AbortSignal | null | undefined;
      vi.stubGlobal('fetch', (_: string, o: RequestInit) => {
        signal = o.signal;
        return f();
      });
      let done: boolean | null = null;
      void fetchRemote().then((v) => {
        done = v;
      });
      await vi.advanceTimersByTimeAsync(TIMEOUT_MS - 1);
      expect(done).toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(done).toBe(false);
      expect(signal?.aborted).toBe(true);
      expect(all()).toEqual(BUILT);
    }
    expect(TIMEOUT_MS).toBe(2000);
  });

  it('an answer after the two seconds is not used either', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      () => new Promise((ok) => setTimeout(() => ok(new Response(JSON.stringify(FULL))), TIMEOUT_MS + 500)),
    );
    const got = fetchRemote();
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS + 1000);
    expect(await got).toBe(false);
    expect(all()).toEqual(BUILT);
  });

  it('not in order: one wrong value drops the whole file, the right ones with it', async () => {
    const off = { ads: { double_cash: false } };
    const broken: unknown[] = [
      [],
      null,
      7,
      'off',
      { ads: [] },
      { ads: null },
      { ads: 'off' },
      { ads: { double_cash: 0 } },
      { ads: { double_cash: 'false' } },
      { ...off, products: { no_ads: null } },
      { ...off, depts: { hunt: 1 } },
      { ...off, events: [] },
      { ...off, events: { '2026-12-29': false } }, // a Tuesday
      { ...off, events: { '2026-12-28': 3 } },
      { ...off, events: { '2026-12-28': { first: '2026-12-29' } } },
      { ...off, events: { '2026-12-28': { first: 20816, last: 20818 } } },
      { ...off, events: { '2026-12-28': { first: '2026-12-31', last: '2026-12-30' } } },
      { ...off, events: { '2026-12-28': { first: '2026-12-31', last: '2027-01-04' } } }, // into the next week
      { ...off, events: { '2026-12-28': { first: '2026-12-27', last: '2026-12-30' } } },
      { ...off, events: { '2027-02-22': { first: '2027-02-28', last: '2027-02-30' } } },
      { ...off, events: { 'next week': false } },
    ];
    for (const b of ['', '<html>', '{"ads":{"double_cash":false}', ...broken.map((v) => JSON.stringify(v))]) {
      vi.stubGlobal('fetch', answer(b));
      expect(await fetchRemote(), b).toBe(false);
      expect(all(), b).toEqual(BUILT);
    }
  });

  it('keys missing: what is not named stays as built', async () => {
    for (const v of [{}, { ads: {} }, { events: {} }, { ads: {}, products: {}, depts: {}, events: {} }]) {
      vi.stubGlobal('fetch', answer(JSON.stringify(v)));
      expect(await fetchRemote()).toBe(true);
      expect(all()).toEqual(BUILT);
    }
  });

  it('keys we do not know: passed over, and a number is never used', async () => {
    const v = { caps: { double_cash: 99 }, prices: [1], ads: { soon: false }, depts: { constructor: false } };
    vi.stubGlobal('fetch', answer(JSON.stringify(v)));
    expect(await fetchRemote()).toBe(true);
    expect(all()).toEqual(BUILT);
    const kinds = Object.values(parseRemote({ ...FULL, daily: 4 })).flatMap((m: ReadonlyMap<unknown, unknown>) => [
      ...m.values(),
    ]);
    expect(kinds.filter((x) => typeof x === 'number')).toEqual([]);
  });
});

describe('the switches, off and on', () => {
  it('are asked of our own server, once, with nothing about the player', async () => {
    const f = answer(JSON.stringify(FULL));
    vi.stubGlobal('fetch', f);
    expect(await fetchRemote()).toBe(true);
    expect(f.mock.calls).toEqual([
      ['https://collector.example/config', expect.objectContaining({ credentials: 'omit' })],
    ]);
  });

  it('every placement, product and department goes off alone and comes back', () => {
    for (const [kind, on] of [
      ['ads', adOn],
      ['products', productOn],
      ['depts', deptOn],
    ] as const) {
      const ask = on as (id: string) => boolean;
      expect(NAMES[kind].length).toBeGreaterThan(2);
      for (const id of NAMES[kind]) {
        setRemote(parseRemote({ [kind]: { [id]: false } }));
        expect(NAMES[kind].filter((x) => !ask(x))).toEqual([id]);
        setRemote(parseRemote({ [kind]: { [id]: true } }));
        expect(all()).toEqual(BUILT);
      }
    }
  });

  it('a file looked over before it goes up: wrong values, and names the game does not have', () => {
    expect(problems(JSON.stringify(FULL))).toEqual([]);
    expect(problems('{')).toHaveLength(1);
    expect(problems('{"ads":{"double_cash":3}}')[0]).toContain('ads.double_cash');
    expect(problems('{"ads":{"dubble_cash":false},"dept":{}}')).toHaveLength(2);
    expect(problems('{"depts":{"lobby":false}}')).toHaveLength(1);
  });
});

describe("the event's days", () => {
  const built = eventOf(W);
  const set = (v: unknown): void => setRemote(parseRemote({ events: { [iso(7 * W - 3)]: v } }));

  it('off: none that week, the next one named instead, and the other weeks as they were', () => {
    set(false);
    expect(eventDays(W)).toBeNull();
    for (let d = 0; d < 7; d++) {
      expect(liveEvent(MON + d * DAY)).toBeNull();
      expect(nextEvent(MON + d * DAY)).toEqual(eventOf(W + 1));
    }
    expect(calendar(dayOf(MON), 14).filter((d) => d.ev?.w === W)).toEqual([]);
    expect(calendar(dayOf(MON), 14).some((d) => d.ev?.w === W + 1)).toBe(true);
    set(true);
    expect(all()).toEqual(BUILT);
  });

  it('several weeks off in a row: the first one after them', () => {
    const off = Object.fromEntries([0, 1, 2].map((k) => [iso(7 * (W + k) - 3), false]));
    setRemote(parseRemote({ events: off }));
    expect(nextEvent(MON)).toEqual(eventOf(W + 3));
  });

  it('moved: the same event, on the days given and no others', () => {
    const mon = dayOf(MON);
    set({ first: iso(mon + 1), last: iso(mon + 2) });
    expect(heldEvent(W)).toEqual({ ...built, from: mon + 1, to: mon + 3, days: 2 });
    expect([0, 1, 2, 3, 4, 5, 6].filter((d) => liveEvent(MON + d * DAY))).toEqual([1, 2]);
    expect(nextEvent(MON).from).toBe(mon + 1);
    expect(nextEvent(MON + 3 * DAY)).toEqual(eventOf(W + 1));
    expect(
      calendar(mon, 7)
        .filter((d) => d.ev)
        .map((d) => d.day),
    ).toEqual([mon + 1, mon + 2]);
    set({ first: iso(mon), last: iso(mon + 6) }); // the whole week
    expect(calendar(mon, 7).every((d) => d.ev?.w === W)).toBe(true);
  });

  it('the pages say the same', () => {
    const s = parseSave(null);
    s.races = 60;
    const now = built.from * DAY + 1000;
    expect(eventHtml(s, now)).toContain('evride');
    expect(liveHtml(s, now)).toContain('evgo on');
    const cal = calHtml(now);
    set(false);
    expect(eventHtml(s, now)).not.toContain('evride');
    expect(liveHtml(s, now)).not.toContain('evgo on');
    expect(calHtml(now)).not.toBe(cal);
    set(true);
    expect(calHtml(now)).toBe(cal);
  });
});
