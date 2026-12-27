// §3.3.257: a page of r65 left open since before this version writes the save as it knows it: whole, version 6, and
// no lab. The backup slot, written when this version last started, still has the lab.
import { describe, expect, it } from 'vitest';
import { chooseSave } from './saveBoot';

const lab = { core: { played: 30, data: 12 }, research: { a: 1 }, owned: { garage: [7] } };
const save = (more: object) => JSON.stringify({ uid: 'one', races: 40, played: 40, at: 100, ...more });
const mine = save({ v: 7, cash: 500, lab });
const old = save({ v: 6, cash: 900, races: 41, played: 41, at: 200 });
const read = (data: string, backup: string | null) => chooseSave({ ok: true, data, backup });

describe('a save an old page wrote over', () => {
  it('gets its lab back from the backup, and the rest is what was written last', () => {
    const c = read(old, mine);
    expect([c.save.cash, c.save.races]).toEqual([900, 41]);
    expect(c.save.lab).toEqual(lab);
  });

  it('leaves the backup alone until a save with the lab is written', () => {
    expect(read(old, mine).backup).toBeUndefined();
    // the page was closed before it wrote: the next start finds the same two and gives the same
    expect(read(old, mine).save.lab).toEqual(lab);
    const next = save({ v: 7, at: 300, lab });
    expect(read(next, mine).backup).toBe(next);
  });

  it('takes nothing from the backup of another career', () => {
    const c = read(save({ v: 6, uid: 'two', at: 200 }), mine);
    expect(c.save.lab).toEqual({ core: { played: 40 } });
    expect(c.backup).toBeDefined();
  });

  it('changes nothing for a save on its first start here', () => {
    const c = read(old, save({ v: 6, races: 38, played: 38 }));
    expect(c.save.lab).toEqual({ core: { played: 41 } });
    expect(c.backup).toBe(old);
    expect(read(old, null).backup).toBe(old);
  });
});
