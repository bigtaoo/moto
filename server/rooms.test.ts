import { describe, expect, it } from 'vitest';
import type { Peer } from './lobby.ts';
import { Bot, FakeClock } from './mpBot.ts';
import { BATCH_MS, type ClientMsg, FRAMES_PER_BATCH, GRACE_MS, LOBBY_MS, SEATS, type ServerMsg } from './mpProtocol.ts';
import { RoomManager, type RoomOptions } from './roomManager.ts';

// The whole room flow on a fake clock (T15, §3.3.139): 2-8 bots, each with a stand-in sim that folds
// every confirmed input into a hash, through the lobby, the metronome, drops and resumes, to the end.
// Messages are queued both ways and delivered after each timer, as a network would, so nothing a bot
// says is handled in the middle of the server's own broadcast.

const V = 53;

class Net {
  readonly clock = new FakeClock();
  readonly rooms: RoomManager;
  private readonly queue: (() => void)[] = [];

  constructor(options: Omit<RoomOptions, 'clock'> = {}) {
    this.rooms = new RoomManager({ ...options, clock: this.clock });
    this.clock.settle = () => this.flush();
  }

  /** A connected bot. `bye()` drops its socket; `peer` is what the server sees. */
  join(bot = new Bot(), v = V): { bot: Bot; peer: Peer; say: (m: ClientMsg) => void; bye: () => void } {
    let open = true;
    const peer: Peer = {
      v,
      send: (text) => {
        if (open) this.queue.push(() => bot.receive(JSON.parse(text) as ServerMsg));
      },
      close: () => {
        open = false;
        this.queue.push(() => this.rooms.disconnect(peer));
      },
    };
    const say = (m: ClientMsg): void => {
      if (open) this.queue.push(() => this.rooms.handle(peer, m));
    };
    bot.send = say;
    return {
      bot,
      peer,
      say: (m) => {
        say(m);
        this.flush();
      },
      bye: () => {
        open = false;
        this.rooms.disconnect(peer);
        this.flush();
      },
    };
  }

  flush(): void {
    for (let n = 0; this.queue.length > 0; n++) {
      if (n > 100_000) throw new Error('the network never went quiet');
      this.queue.shift()?.();
    }
  }

  run(ms: number): void {
    this.clock.advance(ms);
    this.flush();
  }
}

const frames = (bot: Bot) => bot.got.filter((m): m is Extract<ServerMsg, { type: 'frames' }> => m.type === 'frames');

describe('lobby', () => {
  it('quick start fills one room, which opens after 30 s with the AI in the empty seats', () => {
    const net = new Net();
    const a = net.join();
    const b = net.join();
    a.say({ type: 'quick' });
    net.run(10_000);
    b.say({ type: 'quick' });
    expect(a.bot.code).toBe(b.bot.code);
    expect(b.bot.last('lobby')).toMatchObject({ host: false, startsIn: LOBBY_MS - 10_000 });
    expect(a.bot.last('lobby')?.tags).toHaveLength(2);
    net.run(LOBBY_MS - 10_000 - 1);
    expect(a.bot.start).toBeNull();
    net.run(1);
    expect(a.bot.start).toMatchObject({ seat: 0, humans: [0, 1] });
    expect(b.bot.start).toMatchObject({ seat: 1, humans: [0, 1], seed: a.bot.start?.seed });
    const tags = a.bot.start?.tags ?? [];
    expect(tags).toHaveLength(SEATS);
    expect(tags.slice(2).every((t) => t === null)).toBe(true);
    expect(a.bot.start?.key).not.toBe(b.bot.start?.key);
    expect(net.rooms.counts).toMatchObject({ lobbies: 0, races: 1 });
  });

  it('each seat starts with every person’s look; the AI and a game that sent none get null (§3.3.144)', () => {
    const net = new Net();
    const [a, b, c] = [net.join(), net.join(), net.join()];
    a.say({ type: 'create', look: [3, 12, 2] });
    b.say({ type: 'join', code: a.bot.code, look: [1, 0, 5] });
    c.say({ type: 'quick' });
    net.run(LOBBY_MS);
    const looks = [[3, 12, 2], [1, 0, 5], null, null, null, null, null, null];
    for (const x of [a, b, c]) expect(x.bot.start?.looks).toEqual(looks);
  });

  it('the eighth human opens the room at once; the ninth gets a new one', () => {
    const net = new Net();
    const bots = Array.from({ length: 9 }, () => net.join());
    for (const b of bots.slice(0, 7)) b.say({ type: 'quick' });
    expect(bots[0].bot.start).toBeNull();
    bots[7].say({ type: 'quick' });
    expect(bots.slice(0, 8).map((b) => b.bot.start?.seat)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    bots[8].say({ type: 'quick' });
    expect(bots[8].bot.code).not.toBe(bots[0].bot.code);
    expect(net.rooms.counts).toMatchObject({ lobbies: 1, races: 1 });
  });

  it('quick start picks the fullest room; only the host can open early', () => {
    const net = new Net();
    const [a, b, c, d] = [net.join(), net.join(), net.join(), net.join()];
    a.say({ type: 'create' });
    b.say({ type: 'create' });
    c.say({ type: 'join', code: b.bot.code });
    d.say({ type: 'quick' });
    expect(d.bot.code).toBe(b.bot.code);
    c.say({ type: 'go' });
    expect(c.bot.last('error')).toEqual({ type: 'error', code: 'host' });
    b.say({ type: 'go' });
    expect(d.bot.start).toMatchObject({ seat: 2, humans: [0, 1, 2] });
    expect(a.bot.start).toBeNull();
  });

  it('the host leaving hands the room on; the last one out closes it', () => {
    const net = new Net();
    const [a, b] = [net.join(), net.join()];
    a.say({ type: 'create' });
    b.say({ type: 'join', code: a.bot.code });
    a.say({ type: 'leave' });
    expect(b.bot.last('lobby')).toMatchObject({ host: true, tags: [b.bot.last('lobby')?.you] });
    b.bye();
    expect(net.rooms.counts).toMatchObject({ lobbies: 0, races: 0, sockets: 0 });
    net.run(LOBBY_MS);
    expect(b.bot.start).toBeNull();
  });

  it('codes, lists and versions', () => {
    const net = new Net();
    const [a, b, old, late] = [net.join(), net.join(), net.join(new Bot(), V - 1), net.join()];
    a.say({ type: 'create' });
    old.say({ type: 'list' });
    expect(old.bot.last('rooms')?.rooms).toEqual([]);
    old.say({ type: 'join', code: a.bot.code });
    expect(old.bot.last('error')?.code).toBe('version');
    old.say({ type: 'quick' });
    expect(old.bot.code).not.toBe(a.bot.code);
    b.say({ type: 'list' });
    expect(b.bot.last('rooms')?.rooms).toEqual([{ code: a.bot.code, humans: 1, startsIn: LOBBY_MS }]);
    b.say({ type: 'join', code: a.bot.code === '000000' ? '000001' : '000000' });
    expect(b.bot.last('error')?.code).toBe('nope');
    b.say({ type: 'join', code: a.bot.code });
    b.say({ type: 'create' });
    expect(b.bot.last('error')?.code).toBe('busy');
    net.run(LOBBY_MS);
    late.say({ type: 'join', code: a.bot.code });
    expect(late.bot.last('error')?.code).toBe('started');
  });

  it('refuses rooms past the cap', () => {
    const net = new Net({ maxRooms: 2 });
    const [a, b, c] = [net.join(), net.join(), net.join()];
    a.say({ type: 'create' });
    b.say({ type: 'create' });
    c.say({ type: 'create' });
    expect(c.bot.last('error')?.code).toBe('rooms');
  });
});

/** `n` bots in one room, opened by the host. */
function race(n: number, options: Omit<RoomOptions, 'clock'> = {}, bot: (i: number) => Bot = () => new Bot()) {
  const net = new Net(options);
  const bots = Array.from({ length: n }, (_, i) => net.join(bot(i)));
  bots[0].say({ type: 'create' });
  for (const b of bots.slice(1)) b.say({ type: 'join', code: bots[0].bot.code });
  if (n < SEATS) bots[0].say({ type: 'go' });
  return { net, bots };
}

describe('race', () => {
  it('the metronome sends FRAMES_PER_BATCH ticks every BATCH_MS, 30 a second, input or none', () => {
    const { net, bots } = race(2, {}, () => new Bot({ every: 0 }));
    net.run(1_001); // 30 pulses of 33.3 ms land a hair past 1000 in floating point
    const f = frames(bots[1].bot);
    const pulses = Math.round(1_000 / BATCH_MS);
    expect(f.map((m) => m.to)).toEqual(Array.from({ length: pulses }, (_, i) => (i + 1) * FRAMES_PER_BATCH));
    expect(pulses * FRAMES_PER_BATCH).toBe(30);
    expect(f.every((m) => m.ins.length === 0)).toBe(true);
  });

  it.each([2, 5, 8])('%i bots race to the end with one hash and finish together', (n) => {
    const { net, bots } = race(n);
    net.run(29_000);
    expect(bots[0].bot.over).toBeUndefined();
    net.run(2_000);
    for (const { bot } of bots) {
      expect(bot.over).toEqual({ type: 'over', reason: 'finish', tick: 900 });
      expect(bot.hash).toBe(bots[0].bot.hash);
      expect(bot.hashes.size).toBe(6);
    }
    expect(frames(bots[0].bot).some((m) => m.ins.length > 0)).toBe(true);
    expect(net.rooms.counts).toEqual({ lobbies: 0, races: 0, sockets: 0 });
  });

  it('a different hash ends the race as a desync for everybody', () => {
    const { net, bots } = race(3, {}, (i) => new Bot({ lieAt: i === 2 ? 300 : -1 }));
    net.run(31_000);
    for (const { bot } of bots) expect(bot.over).toEqual({ type: 'over', reason: 'desync', tick: 300 });
    const seen = frames(bots[0].bot);
    expect(seen[seen.length - 1]?.to).toBeLessThan(330);
  });

  it('different ends are a desync too', () => {
    const { net, bots } = race(2, {}, (i) => new Bot({ endAt: i === 0 ? 900 : 903 }));
    net.run(31_000);
    for (const { bot } of bots) expect(bot.over).toMatchObject({ reason: 'desync', tick: 900 });
  });

  it('the relay ends a race nobody finishes at its cap', () => {
    const { net, bots } = race(2, { maxTicks: 300 }, () => new Bot({ endAt: 10_000 }));
    net.run(11_000);
    expect(bots[0].bot.over).toEqual({ type: 'over', reason: 'cap', tick: 300 });
  });
});

describe('drops', () => {
  it('a seat that drops is held without steer; the race goes on; it resumes and agrees', () => {
    const { net, bots } = race(3);
    net.run(10_050);
    const [, b] = bots;
    const key = b.bot.start?.key ?? '';
    const last = b.bot.tick;
    b.bye();
    expect(bots[0].bot.last('seat')).toEqual({ type: 'seat', seat: 1, state: 'off' });
    const before = frames(bots[0].bot).length;
    net.run(5_000);
    expect(frames(bots[0].bot).length).toBe(before + Math.round(5_000 / BATCH_MS));
    const held = frames(bots[0].bot)
      .flatMap((m) => m.ins)
      .filter((x) => x.seat === 1 && x.tick > last);
    expect(held[0]).toMatchObject({ steer: 0, bits: 0 });
    const back = net.join(b.bot);
    back.say({ type: 'resume', code: bots[0].bot.code, key, last });
    expect(b.bot.last('resync')).toMatchObject({ seat: 1, seed: bots[0].bot.start?.seed });
    expect(b.bot.tick).toBe(bots[0].bot.tick);
    expect(bots[2].bot.last('seat')).toEqual({ type: 'seat', seat: 1, state: 'back' });
    net.run(20_000);
    for (const { bot } of [bots[0], back, bots[2]]) {
      expect(bot.over).toMatchObject({ reason: 'finish', tick: 900 });
      expect(bot.hash).toBe(bots[0].bot.hash);
    }
  });

  it('a page that lost everything resumes from tick 0 and still agrees', () => {
    const { net, bots } = race(2);
    net.run(12_000);
    const key = bots[1].bot.start?.key ?? '';
    bots[1].bye();
    net.run(3_000);
    bots[1].bot.forget();
    const back = net.join(bots[1].bot);
    back.say({ type: 'resume', code: bots[0].bot.code, key, last: 0 });
    net.run(20_000);
    expect(back.bot.over).toMatchObject({ reason: 'finish' });
    expect(back.bot.hash).toBe(bots[0].bot.hash);
  });

  it('after 60 s offline the seat has left: a marker in the stream, and no way back', () => {
    const { net, bots } = race(2, {}, () => new Bot({ endAt: 3_000 }));
    net.run(5_000);
    const key = bots[1].bot.start?.key ?? '';
    bots[1].bye();
    net.run(GRACE_MS - 100);
    expect(bots[0].bot.last('seat')?.state).toBe('off');
    net.run(200);
    expect(bots[0].bot.last('seat')).toEqual({ type: 'seat', seat: 1, state: 'gone' });
    const left = frames(bots[0].bot).flatMap((m) => m.left ?? []);
    expect(left).toHaveLength(1);
    expect(left[0].seat).toBe(1);
    const back = net.join(bots[1].bot);
    back.say({ type: 'resume', code: bots[0].bot.code, key, last: 0 });
    expect(back.bot.last('error')?.code).toBe('gone');
    net.run(60_000);
    expect(bots[0].bot.over).toMatchObject({ reason: 'finish', tick: 3_000 });
  });

  it('a resume with the wrong key, version or room is refused', () => {
    const { net, bots } = race(2);
    net.run(1_000);
    const code = bots[0].bot.code;
    const key = bots[1].bot.start?.key ?? '';
    bots[1].bye();
    const x = net.join();
    x.say({ type: 'resume', code, key: '0'.repeat(32), last: 0 });
    expect(x.bot.last('error')?.code).toBe('nope');
    const old = net.join(new Bot(), V + 1);
    old.say({ type: 'resume', code, key, last: 0 });
    expect(old.bot.last('error')?.code).toBe('version');
    x.say({ type: 'resume', code: code === '999999' ? '999998' : '999999', key, last: 0 });
    expect(x.bot.last('error')?.code).toBe('gone');
  });

  it('a resume from a second tab takes the seat from the first', () => {
    const { net, bots } = race(2);
    net.run(1_000);
    let closed = 0;
    const first = bots[1].peer;
    const close = first.close;
    first.close = (c) => {
      closed = c;
      close(c);
    };
    const tab = net.join(new Bot());
    tab.say({ type: 'resume', code: bots[0].bot.code, key: bots[1].bot.start?.key ?? '', last: 0 });
    expect(closed).toBe(4001);
    expect(tab.bot.last('resync')?.seat).toBe(1);
    expect(bots[0].bot.last('seat')).toBeUndefined();
  });

  it('everybody leaving ends the race quietly; a leave is at once', () => {
    const { net, bots } = race(2);
    net.run(1_000);
    bots[0].say({ type: 'leave' });
    expect(bots[1].bot.last('seat')).toEqual({ type: 'seat', seat: 0, state: 'gone' });
    bots[1].bye();
    net.run(GRACE_MS);
    expect(net.rooms.counts).toEqual({ lobbies: 0, races: 0, sockets: 0 });
    expect(bots[1].bot.over).toBeUndefined();
  });
});

it('a socket that dies on the very resync leaves the seat to its grace, not to a dead line (§3.3.269)', () => {
  const { net, bots } = race(2, {}, () => new Bot({ endAt: 3_000 }));
  net.run(2_000);
  const key = bots[1].bot.start?.key ?? '';
  bots[1].bye();
  const back = net.join(bots[1].bot);
  back.peer.send = () => {
    back.peer.send = () => {}; // a socket says once that it is gone
    back.bye();
  };
  back.say({ type: 'resume', code: bots[0].bot.code, key, last: 0 });
  net.run(GRACE_MS + 100);
  expect(bots[0].bot.last('seat')).toEqual({ type: 'seat', seat: 1, state: 'gone' });
});
