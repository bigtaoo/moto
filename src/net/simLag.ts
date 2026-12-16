// §3.3.143: a simulated network for the multiplayer tests. The A16 has no SIM card and only ever sees
// Wi-Fi, so a mobile network is played by this: `?lag=60&jitter=20` holds every message the client sends
// and every one it receives for 60 ms ± 20 (uniform), each way, in order, as a TCP socket would deliver
// them. The socket opens two lags late (the handshake's round trip). Dev builds only: session.ts calls it
// behind `import.meta.env.DEV`, so the player build carries none of it. Anything measured with it is
// "simulated", and the round logs say so.

/** The address's `?lag=` and `?jitter=` in ms, or null when there is no lag to simulate. */
export function lagParams(search: string): { lag: number; jitter: number } | null {
  const q = new URLSearchParams(search);
  const lag = Math.max(0, Number(q.get('lag')) || 0);
  const jitter = Math.min(lag, Math.max(0, Number(q.get('jitter')) || 0));
  return lag > 0 ? { lag, jitter } : null;
}

/** One direction of the line: messages leave in order, each held `lag ± jitter`, never overtaking. */
export class Delay {
  private last = 0;
  constructor(
    private readonly lag: number,
    private readonly jitter: number,
    private readonly rand: () => number = Math.random,
  ) {}

  /** When a message put on the line at `now` comes off it. */
  due(now: number): number {
    const d = this.lag + (this.rand() * 2 - 1) * this.jitter;
    this.last = Math.max(this.last, now + Math.max(0, d));
    return this.last;
  }
}

/**
 * The line's far end: what comes off it, strictly in the order it went on. One timer per message would not
 * do: a timer's delay is whole milliseconds, so two messages due in the same millisecond, set from different
 * moments, can fire the wrong way round, and a pulse that overtakes the one before it loses that one's
 * inputs (`NetInputSource.add` takes ticks past `to` only). At 30 pulses a second that happened within a
 * race and ended it in a desync no real socket would cause.
 */
export class Queue {
  private readonly q: { at: number; fn: () => void }[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  stopped = false;

  constructor(private readonly now: () => number = () => performance.now()) {}

  /** Run `fn` at `at` (ms on `now`'s clock), after everything put on before it. */
  put(at: number, fn: () => void): void {
    this.q.push({ at, fn });
    if (this.timer === null) this.arm();
  }

  /** Run what is due, in order; anything due later waits for its time. */
  drain(): void {
    this.timer = null;
    for (let m = this.q[0]; m && m.at <= this.now() && !this.stopped; m = this.q[0]) {
      this.q.shift();
      m.fn();
    }
    if (this.q.length > 0 && !this.stopped) this.arm();
  }

  private arm(): void {
    this.timer = setTimeout(() => this.drain(), Math.max(0, Math.ceil(this.q[0].at - this.now())));
  }
}

/**
 * A WebSocket seen through the delay: the same `send`, `close`, `readyState` and handlers session.ts uses.
 * A handler nulled by the session stops deliveries at once, as with a real socket.
 */
export class LaggedSocket {
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  private readonly up: Delay;
  private readonly down: Delay;
  private readonly outQ = new Queue();
  private readonly inQ = new Queue();
  private opened = false;

  constructor(
    private readonly ws: WebSocket,
    lag: number,
    jitter: number,
  ) {
    this.up = new Delay(lag, jitter);
    this.down = new Delay(lag, jitter);
    ws.onopen = (ev) => {
      // a round trip for the handshake: one lag is the real socket's own, so wait the second here
      this.inQ.put(this.down.due(performance.now()), () => {
        this.opened = true;
        this.onopen?.(ev);
      });
    };
    ws.onmessage = (ev) => this.inQ.put(this.down.due(performance.now()), () => this.onmessage?.(ev));
    ws.onclose = (ev) => this.inQ.put(this.down.due(performance.now()), () => this.onclose?.(ev));
  }

  get readyState(): number {
    const s = this.ws.readyState;
    return s === WebSocket.OPEN && !this.opened ? WebSocket.CONNECTING : s;
  }

  send(text: string): void {
    this.outQ.put(this.up.due(performance.now()), () => {
      if (this.ws.readyState === WebSocket.OPEN) this.ws.send(text);
    });
  }

  close(code?: number): void {
    this.inQ.stopped = this.outQ.stopped = true;
    this.ws.close(code);
  }
}

/** The socket session.ts talks through: the plain one, or in a dev build with `?lag=`, a lagged one. */
export function openLagged(url: string, search: string): WebSocket | null {
  const p = lagParams(search);
  if (!p) return null;
  return new LaggedSocket(new WebSocket(url), p.lag, p.jitter) as unknown as WebSocket;
}
