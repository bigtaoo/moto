import { beforeEach, describe, expect, it, vi } from 'vitest';
import { guardFrames } from './frameGuard';

// S01: the frame loop's guard. A fake rAF queues the next frame; `run` plays n of them.

function rig(step: (n: number) => void, limit = 5) {
  let next: ((now: number) => void) | null = null;
  const on = { onThrow: vi.fn(), onCrash: vi.fn() };
  const g = guardFrames(
    step,
    on,
    (cb) => {
      next = cb;
    },
    limit,
  );
  next = g.frame;
  let t = 0;
  const run = (n: number) => {
    for (let i = 0; i < n && next; i++) {
      const f = next;
      next = null;
      f(++t);
    }
  };
  return { ...g, on, run, scheduled: () => next !== null };
}

describe('frame guard', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('runs frames that do not throw, forever', () => {
    let n = 0;
    const g = rig(() => {
      n++;
    });
    g.run(100);
    expect(n).toBe(100);
    expect(g.on.onThrow).not.toHaveBeenCalled();
    expect(g.scheduled()).toBe(true);
  });

  it('rides out a few bad frames and says so once a streak', () => {
    let i = 0;
    const g = rig(() => {
      i++;
      if (i % 10 < 3) throw new Error('blip');
    });
    g.run(50);
    expect(g.state.stopped).toBe(false);
    expect(g.on.onThrow).toHaveBeenCalledTimes(6); // frames 1-2, 10-12, 20-22, 30-32, 40-42, 50
    expect(g.on.onCrash).not.toHaveBeenCalled();
  });

  it('stops after the limit of frames in a row that threw, and schedules nothing more', () => {
    const boom = new Error('boom');
    let n = 0;
    const g = rig(() => {
      n++;
      throw boom;
    });
    g.run(100);
    expect(n).toBe(5);
    expect(g.state.stopped).toBe(true);
    expect(g.on.onThrow).toHaveBeenCalledTimes(1);
    expect(g.on.onCrash).toHaveBeenCalledWith(boom, 5);
    expect(g.scheduled()).toBe(false);
  });
});
