// T12 (§3.3.132): the daily's run to chase from the collector's ghost board (src/netGhost.ts). What comes back
// is a stranger's: only one of the asked day's daily runs, on this build, whole and within its caps, is taken,
// and nothing that goes wrong on the way (offline, slow, an error) does anything but leave it null.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rideDaily } from '../scripts/dailyRide';
import { identify, setTelemetryUrl } from './collect';
import { NetGhost, TIMEOUT_MS, boardUrl } from './netGhost';
import { SIM_VERSION } from './sim/config';

const DAY = 20801;
const run = rideDaily(DAY);
const answer = (body: unknown, status = 200) =>
  Promise.resolve(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  setTelemetryUrl('https://collect.example/c');
  identify('abc123');
  fetchMock = vi.fn(() => answer({ s: run.s, g: run }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  setTelemetryUrl(null);
});

describe('the ghost board', () => {
  it("is the collector's address with /g for /c, and none without a collector", () => {
    expect(boardUrl()).toBe('https://collect.example/g');
    setTelemetryUrl('');
    expect(boardUrl()).toBe('');
    setTelemetryUrl('https://collect.example/other');
    expect(boardUrl()).toBe('');
  });
});

describe('fetching the run to chase', () => {
  it('takes a good run of the day, asked by build, day and the own best', async () => {
    const n = new NetGhost();
    expect(n.peek(DAY)).toBeNull(); // nothing until it has come back
    const g = await n.prefetch(DAY, 1200.7);
    expect(g?.s).toBe(run.s);
    expect(n.peek(DAY)).toEqual(g);
    expect(n.peek(DAY + 1)).toBeNull();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://collect.example/g?v=${SIM_VERSION}&day=${DAY}&near=1200`);
    expect(init.credentials).toBe('omit');
  });

  it('asks once a day, and again only when the own best went up', async () => {
    const n = new NetGhost();
    await n.prefetch(DAY, 100);
    await n.prefetch(DAY, 50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await n.prefetch(DAY, 200);
    await n.prefetch(DAY + 1, 0);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('asks for nothing without a collector', async () => {
    setTelemetryUrl('');
    expect(await new NetGhost().prefetch(DAY, 0)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['offline', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['no run yet', () => answer('', 204)],
    ['a server error', () => answer('oops', 500)],
    ['not JSON', () => answer('<html>')],
    ['too long', () => answer({ s: run.s, g: run, pad: 'x'.repeat(20_000) })],
    ['the score not the run’s', () => answer({ s: run.s + 1, g: run })],
    ['a score of nothing', () => answer({ s: 0, g: { ...run, s: 0 } })],
    ['another build', () => answer({ s: run.s, g: { ...run, v: run.v + 1 } })],
    ['another day', () => answer({ s: run.s, g: rideDaily(DAY + 1) })],
    ['a bad field', () => answer({ s: run.s, g: { ...run, h: 'zz' } })],
    ['no run at all', () => answer({ s: run.s })],
    ['a list', () => answer([run])],
  ])('leaves it null on %s', async (_, reply) => {
    fetchMock.mockImplementation(reply);
    const n = new NetGhost();
    expect(await n.prefetch(DAY, 0)).toBeNull();
    expect(n.peek(DAY)).toBeNull();
  });

  it('gives up after the timeout, without waiting for the race', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_: string, init: RequestInit) =>
        new Promise((_ok, no) => init.signal?.addEventListener('abort', () => no(new DOMException('', 'AbortError')))),
    );
    const n = new NetGhost();
    const p = n.prefetch(DAY, 0);
    expect(n.peek(DAY)).toBeNull();
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS + 10);
    expect(await p).toBeNull();
  });

  it('drops an answer that comes back after the day was asked again', async () => {
    let late: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((ok) => (late = ok)));
    const n = new NetGhost();
    const first = n.prefetch(DAY, 0);
    fetchMock.mockImplementationOnce(() => answer('', 204));
    await n.prefetch(DAY, 500);
    late(new Response(JSON.stringify({ s: run.s, g: run })));
    await first;
    expect(n.peek(DAY)).toBeNull();
  });
});

describe('sending a run', () => {
  it('sends the run and the anonymous id, nothing else', () => {
    new NetGhost().send(run);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://collect.example/g');
    expect(init.method).toBe('POST');
    const body = JSON.parse(init.body as string);
    expect(Object.keys(body).sort()).toEqual(['g', 'uid']);
    expect(body.uid).toBe('abc123');
    expect(body.g).toEqual(run);
  });

  it('sends nothing without a collector or a score', () => {
    new NetGhost().send({ ...run, s: 0 });
    setTelemetryUrl('');
    new NetGhost().send(run);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not throw when the network does', () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError('offline')));
    expect(() => new NetGhost().send(run)).not.toThrow();
    fetchMock.mockImplementation(() => {
      throw new TypeError('no fetch');
    });
    expect(() => new NetGhost().send(run)).not.toThrow();
  });
});
