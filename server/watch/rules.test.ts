import { describe, expect, it } from 'vitest';
import type { Status } from '../ops.ts';
import { step, type Look, type News, type Watching } from './rules.ts';

const MIN = 60_000;
const T0 = Date.parse('2026-12-25T10:00:00Z');
const fine = (
  over: { free?: number; writable?: boolean; people?: number; hurt?: number; base?: number } = {},
): Look => {
  const status: Status = {
    disk: { free: over.free ?? 50, total: 100 },
    writable: over.writable ?? true,
    recent: { hours: 6, people: over.people ?? 10, hurt: over.hurt ?? 0, top: [] },
    base: { days: 7, people: 300, hurt: over.base ?? 6 },
  };
  return { up: true, status };
};
const down: Look = { up: false, why: 'gone' };

/** Runs one look a minute and returns what was mailed, as "minute kind name". */
async function live(looks: Look[], tell?: (n: News, minute: number) => void) {
  let w: Watching = { faults: {}, log: [] };
  const sent: string[] = [];
  for (const [i, look] of looks.entries()) {
    const r = await step(w, look, T0 + i * MIN, async (n) => {
      tell?.(n, i);
      sent.push(`${i} ${n.kind} ${n.name}`);
    });
    // through JSON, as the Durable Object's storage would
    w = JSON.parse(JSON.stringify(r.next)) as Watching;
  }
  return { sent, w };
}
const times = (n: number, l: Look): Look[] => Array.from({ length: n }, () => l);

describe('one fault, two mails', () => {
  it('tells once when the server goes and once when it is back', async () => {
    const { sent, w } = await live([...times(3, fine()), ...times(60, down), ...times(60, fine())]);
    expect(sent).toEqual(['3 fault down', '66 over down']);
    expect(w.log).toHaveLength(1);
  });

  it('makes one that comes and goes all night a few long faults, not a mail every few minutes', async () => {
    const looks = Array.from({ length: 8 * 60 }, (_, i) => (i % 10 < 4 ? down : fine()));
    const { sent, w } = await live(looks);
    expect(sent).toEqual(['0 fault down', '7 over down', '10 fault down']);
    // and it is still watched, not muted: once it stays good, that is said
    expect(w.faults.down?.told).toBe(true);
  });

  it('sends again when the mail did not get out, and never the same one twice', async () => {
    const { sent } = await live([...times(5, down), ...times(10, fine())], (_, minute) => {
      if (minute < 3 || (minute > 4 && minute < 11)) throw new Error('mail is down');
    });
    expect(sent).toEqual(['3 fault down', '11 over down']);
  });

  it('says nothing of a fault that was over before any mail got out, but keeps it for the digest', async () => {
    const { sent, w } = await live([down, ...times(10, fine())], (_, minute) => {
      if (minute === 0) throw new Error('mail is down');
    });
    expect(sent).toEqual([]);
    expect(w.log).toHaveLength(1);
  });
});

describe('the disk', () => {
  it('counts as low under a tenth and as mended only from an eighth', async () => {
    const { sent } = await live([
      fine({ free: 10 }),
      fine({ free: 9 }),
      ...times(20, fine({ free: 11 })),
      ...times(11, fine({ free: 13 })),
    ]);
    expect(sent).toEqual(['1 fault disk', '32 over disk']);
  });
  it('is neither mended nor worse while the server cannot be asked', async () => {
    const { sent, w } = await live([fine({ free: 5 }), ...times(30, down)]);
    expect(sent).toEqual(['0 fault disk', '1 fault down']);
    expect(w.faults.disk?.okSince).toBeUndefined();
  });
  it('speaks up when the folder takes no file, and when only /health answers', async () => {
    expect((await live([fine({ writable: false })])).sent).toEqual(['0 fault disk']);
    expect((await live([{ up: true, room: 'full' }, ...times(12, { up: true } as Look)])).sent).toEqual([
      '0 fault disk',
    ]);
  });
});

describe('the error rate', () => {
  it('takes three people, a quarter of those who came, and three times the usual', async () => {
    const quiet = [
      fine({ people: 2, hurt: 2 }),
      fine({ people: 13, hurt: 3 }),
      fine({ people: 12, hurt: 3, base: 60 }),
      fine({ people: 0 }),
    ];
    expect((await live(quiet)).sent).toEqual([]);
    expect((await live([fine({ people: 12, hurt: 3 })])).sent).toEqual(['0 fault errors']);
  });
  it('is over when the share has come down and stayed down for half an hour', async () => {
    const { sent } = await live([fine({ hurt: 4 }), ...times(60, fine({ hurt: 2 })), ...times(31, fine({ hurt: 1 }))]);
    expect(sent).toEqual(['0 fault errors', '91 over errors']);
  });
});
