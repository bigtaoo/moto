// §3.3.256's follow-up: the lobby was gen777 for ever; now it is another tune each time the player comes back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lazy', () => ({ load: async () => null }));
vi.mock('./audioFiles', () => ({
  buffers: new Map(),
  decode: async (n: string) => ({ n }),
  forget: () => undefined,
  late: () => undefined,
  prepare: () => undefined,
}));

/** What has started to play, in order. */
let heard: string[] = [];

class FakeContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  private node() {
    const param = { value: 0, setValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} };
    const n = {
      gain: param,
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
      attack: { value: 0 },
      release: { value: 0 },
      connect: (to: unknown) => to,
    };
    return n;
  }
  createGain() {
    return this.node();
  }
  createDynamicsCompressor() {
    return this.node();
  }
  createBufferSource() {
    const src = {
      buffer: null as { n: string } | null,
      start: () => void heard.push(src.buffer?.n ?? ''),
      stop() {},
      connect: (to: unknown) => to,
    };
    return src;
  }
}

/** A page load of its own: the count of visits starts over. */
const page = () => {
  vi.resetModules();
  return import('./audio');
};
/** A tune asked for is made a moment later. */
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  heard = [];
  vi.stubGlobal('AudioContext', FakeContext);
});
afterEach(() => vi.unstubAllGlobals());

describe("the lobby's tune", () => {
  it('stays put while the player is in the lobby', async () => {
    const a = await page();
    a.unlockAudio();
    a.music(a.titleTrack(0));
    await settle();
    a.music(a.titleTrack(1)); // the results card, then the title: the race counted in the save moves nothing
    await settle();
    expect(heard).toEqual(['gen777']);
  });

  it('is another one after every race, shift or launch: all eight come round before one repeats', async () => {
    const a = await page();
    a.unlockAudio();
    const lobby: string[] = [];
    for (let i = 0; i < a.LOBBY_TUNES * 2; i++) {
      a.music(a.titleTrack(i));
      await settle();
      lobby.push(heard[heard.length - 1]);
      a.music(i % 3 ? a.raceTrack(0, 0, i % 4, i % 4 === 3) : a.shiftTrack(i));
      await settle();
      a.music(a.raceTrack(1)); // from one race straight into the next: still one time away
      await settle();
    }
    expect(new Set(lobby.slice(0, a.LOBBY_TUNES)).size).toBe(a.LOBBY_TUNES);
    expect(lobby.slice(a.LOBBY_TUNES)).toEqual(lobby.slice(0, a.LOBBY_TUNES));
  });

  it('keeps the one the user picked for the first lobby a new player hears', async () => {
    const a = await page();
    a.music(a.titleTrack(0)); // the boot's title: no tap yet, so no sound
    a.unlockAudio(); // the first tap is Race: the tune is asked for, and dropped before it is made
    a.music(a.raceTrack(0));
    await settle();
    a.music(a.titleTrack(1));
    await settle();
    expect(heard).toEqual(['gen0', 'gen777']);
  });

  it("opens a returning player's day on another, and never on a race's, a boss's or a shift's tune", async () => {
    const a = await page();
    const others = new Set<string>(Array.from({ length: 8 }, (_, n) => a.shiftTrack(n)));
    for (let div = 0; div < 12; div++)
      for (let tier = 0; tier < 3; tier++)
        for (let r = 0; r < 4; r++) others.add(a.raceTrack(div, tier, r)).add(a.raceTrack(div, tier, r, true));
    const opens = new Set<string>();
    for (let n = 0; n < a.LOBBY_TUNES; n++) opens.add((await page()).titleTrack(n));
    expect(opens.size).toBe(a.LOBBY_TUNES);
    for (const t of opens) expect(others.has(t)).toBe(false);
  });
});
