// §3.3.177: a challenge that came in with the game (src/app/dareOffer.ts): when its card may go up, what the
// card's button starts, and that it goes up once. The card itself, the platform and the clock are stood in
// for; the flow and the challenge codes are the real ones.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dare } from '../challenge';
import type { Director } from './director';

const host = vi.hoisted(() => ({
  payload: undefined as string | undefined,
  day: 100,
  cut: false,
  page: false,
  results: false,
  cards: [] as { dare: Dare; old: boolean; go: () => void }[],
  events: [] as [string, Record<string, unknown> | undefined][],
}));
vi.mock('./ghostRun', () => ({}));
vi.mock('../platform', async (orig) => ({
  ...(await orig<typeof import('../platform')>()),
  live: () => ({ platform: { id: 'playgama', payload: host.payload } }),
}));
vi.mock('../daily', async (orig) => ({ ...(await orig<typeof import('../daily')>()), today: () => host.day }));
vi.mock('../funnel', async (orig) => ({
  ...(await orig<typeof import('../funnel')>()),
  event: (name: string, data?: Record<string, unknown>) => host.events.push([name, data]),
}));
vi.mock('../i18n/late', () => ({ loadLate: () => Promise.resolve() }));
vi.mock('../view/darePage', () => ({
  openDare: (_app: unknown, dare: Dare, old: boolean, go: () => void) => host.cards.push({ dare, old, go }),
}));

const { clear, offer, ride, watch } = await import('./dareOffer');
const { dareCode, ghostNews } = await import('../challenge');
const { GameFlow } = await import('../gameFlow');
const { parseSave } = await import('../meta');

const DAILY: Dare = { daily: true, seed: 100, div: 0, tier: 0, val: 700 };
const FREE: Dare = { daily: false, seed: 4242, div: 3, tier: 2, val: 1830 };

/** A director with a real flow, `races` races behind it, on the title card. */
function game(races = 9) {
  const flow = new GameFlow();
  const save = parseSave(null);
  save.races = races;
  const build = vi.fn();
  const startRace = vi.fn(() => void flow.go('race'));
  const nextRace = vi.fn(() => void flow.go('race'));
  const app = {
    classList: { contains: (c: string) => c === 'cut' && host.cut },
    querySelector: () => (host.page ? {} : null),
  };
  const hud = {
    results: {
      get open() {
        return host.results;
      },
    },
  };
  const d = { flow, save, race: { build }, startRace, nextRace, parts: { app, hud } } as unknown as Director;
  return { d, flow, save, build, startRace, nextRace };
}

/** Through a race to its results card. */
const toResults = (flow: InstanceType<typeof GameFlow>) => {
  flow.go('race');
  flow.go('results');
  host.results = true;
};

const names = () => host.events.map(([n]) => n);

beforeEach(() => {
  Object.assign(host, { payload: undefined, day: 100, cut: false, page: false, results: false });
  host.cards.length = 0;
  host.events.length = 0;
  ghostNews.dare = null;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("the card's moment", () => {
  it('is the title card with nothing over it', () => {
    const { d, flow } = game();
    expect(clear(d)).toBe(true);
    host.page = true; // a page of the title card, the garage, the pause
    expect(clear(d)).toBe(false);
    host.page = false;
    host.cut = true; // a race is being built behind the cover
    expect(clear(d)).toBe(false);
    host.cut = false;
    flow.enter('launch');
    expect(clear(d)).toBe(false);
  });

  it('is a results card that is up, and never a race', () => {
    const { d, flow } = game();
    flow.go('race');
    expect(clear(d)).toBe(false);
    flow.go('results');
    expect(clear(d)).toBe(false); // the race is over, its card not yet in
    host.results = true;
    expect(clear(d)).toBe(true);
  });
});

describe('the dared race', () => {
  it("is today's daily for a daily code, started from the title card", () => {
    const { d, flow, build, startRace, nextRace, save } = game(0);
    ride(d, true, DAILY);
    expect(flow.kind).toBe('daily');
    expect(ghostNews.dare).toBe(DAILY);
    expect(build).toHaveBeenCalledWith(save);
    expect(startRace).toHaveBeenCalledTimes(1);
    expect(nextRace).not.toHaveBeenCalled();
    expect(host.events).toContainEqual(['drace_start', { day: 100 }]);
  });

  it("is the friend's stage for a free code, with nothing staked, whatever the career has reached", () => {
    const { d, flow, save, startRace } = game(1);
    const cash = save.cash;
    ride(d, false, FREE);
    expect(flow.kind).toBe('free');
    expect(flow.free).toEqual({ div: 3, tier: 2, stake: 0 });
    expect(save.cash).toBe(cash);
    expect(ghostNews.dare).toBe(FREE);
    expect(startRace).toHaveBeenCalledTimes(1);
    expect(names()).toContain('free_start');
  });

  it("is a licence class's road when the code's track is past the divisions, though the player has no such licence", () => {
    const { d, flow, save } = game(1);
    const road: Dare = { daily: false, seed: 77, div: 7, tier: 1, val: 2000 };
    expect(save.reborn).toBe(0);
    ride(d, false, road);
    // as the free race page lines such a road up (src/free.ts `scenes`), so the ghost hook knows it for the dare's
    expect(flow.free).toEqual({ div: 0, tier: 1, road: 7, stake: 0 });
    expect(host.events).toContainEqual(['free_start', { div: 7, tier: 1, stake: 0, cash: save.cash }]);
  });

  it('starts from a results card the way the next race does, and leaves the last free stage behind', () => {
    const { d, flow, save, build, startRace, nextRace } = game();
    flow.stake(save, { div: 1, tier: 1, stake: 0 });
    toResults(flow);
    ride(d, true, DAILY);
    expect(flow.kind).toBe('daily');
    expect(flow.free).toBeNull();
    expect(nextRace).toHaveBeenCalledWith('race_end');
    expect(build).not.toHaveBeenCalled();
    expect(startRace).not.toHaveBeenCalled();
  });

  it('is not started over a race that is already running', () => {
    const { d, flow, build, startRace, nextRace } = game();
    flow.go('race');
    ride(d, true, DAILY);
    expect(flow.kind).toBe('cup');
    expect(ghostNews.dare).toBeNull();
    expect(build).not.toHaveBeenCalled();
    expect(startRace).not.toHaveBeenCalled();
    expect(nextRace).not.toHaveBeenCalled();
  });
});

describe('the card', () => {
  it("takes today's code on as a dare", () => {
    const { d, flow } = game();
    offer(d, DAILY);
    expect(host.cards).toHaveLength(1);
    expect(host.cards[0].old).toBe(false);
    expect(host.events).toContainEqual(['dare_in', { daily: true, old: false }]);
    host.cards[0].go();
    expect(host.events).toContainEqual(['dare_go', { daily: true, old: false }]);
    expect(flow.kind).toBe('daily');
    expect(ghostNews.dare).toBe(DAILY);
  });

  it("offers today's daily with nobody to beat when the code is from a day gone by", () => {
    const { d, flow } = game();
    host.day = 101;
    offer(d, DAILY);
    expect(host.cards[0].old).toBe(true);
    host.cards[0].go();
    expect(flow.kind).toBe('daily');
    expect(ghostNews.dare).toBeNull();
    expect(host.events).toContainEqual(['dare_go', { daily: true, old: true }]);
  });

  it('never calls a free code old: its road is in the code', () => {
    const { d, flow } = game();
    host.day = 999;
    offer(d, FREE);
    expect(host.cards[0].old).toBe(false);
    host.cards[0].go();
    expect(flow.kind).toBe('free');
    expect(ghostNews.dare).toBe(FREE);
  });
});

describe('the watch the boot starts', () => {
  const looks = (n: number) => vi.advanceTimersByTimeAsync(400 * n);

  it('does nothing when the game came with no code, or one that cannot be read', async () => {
    const { d } = game();
    watch(d);
    host.payload = 'hello';
    watch(d);
    await looks(5);
    expect(host.cards).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('puts the card over the title card on the second look, once', async () => {
    const { d } = game();
    host.payload = dareCode(DAILY);
    watch(d);
    await looks(1);
    expect(host.cards).toHaveLength(0);
    await looks(1);
    expect(host.cards).toHaveLength(1);
    expect(host.cards[0].dare).toEqual(DAILY);
    await looks(10);
    expect(host.cards).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reads the code out of a whole pasted line', async () => {
    const { d } = game();
    host.payload = `Can you beat it? Challenge code ${dareCode(FREE)}`;
    watch(d);
    await looks(2);
    expect(host.cards[0].dare).toEqual(FREE);
  });

  it('waits while another page is open, and counts its two looks afresh after it', async () => {
    const { d } = game();
    host.payload = dareCode(DAILY);
    host.page = true; // the welcome back, say
    watch(d);
    await looks(6);
    expect(host.cards).toHaveLength(0);
    host.page = false;
    await looks(1);
    expect(host.cards).toHaveLength(0);
    await looks(1);
    expect(host.cards).toHaveLength(1);
  });

  it("waits for a new player's first race to end: the title card they never saw is not the moment", async () => {
    const { d, flow } = game(0);
    host.payload = dareCode(DAILY);
    watch(d);
    await looks(5); // the boot is about to start the first race off this title card
    expect(host.cards).toHaveLength(0);
    flow.go('race');
    await looks(5);
    expect(host.cards).toHaveLength(0);
    flow.go('results');
    await looks(3); // the card is not in yet
    expect(host.cards).toHaveLength(0);
    host.results = true;
    await looks(2);
    expect(host.cards).toHaveLength(1);
  });

  it('comes up on the title card for a new player who went home instead', async () => {
    const { d, flow } = game(0);
    host.payload = dareCode(DAILY);
    watch(d);
    flow.go('race');
    await looks(1);
    flow.go('title');
    await looks(2);
    expect(host.cards).toHaveLength(1);
  });
});
