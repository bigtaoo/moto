// T03 (§3.3.119): the countdown's wait for a keyboard player's click (src/keyWait.ts) had no test.
import { describe, expect, it } from 'vitest';
import { KeyWait } from './keyWait';

function wait() {
  const said: [number, boolean][] = [];
  return { k: new KeyWait((s, held) => said.push([s, held])), said };
}

describe('KeyWait', () => {
  it('holds a player whose keys never arrived for as long as the countdown asks', () => {
    const { k, said } = wait();
    for (let i = 0; i < 100; i++) expect(k.frame(0.1, false, true)).toBe(true); // ten seconds, still held
    expect(said).toEqual([]);
    expect(k.frame(0.1, true, false)).toBe(false); // the click: the wait is over and reported once
    expect(said).toEqual([[10, true]]);
  });

  it('lets a player who had the keys go after three seconds, and counts the whole wait', () => {
    const { k, said } = wait();
    k.frame(0.1, true, false); // the keys reached the game once
    expect(said).toEqual([]); // nothing waited, nothing said
    let held = 0;
    for (let i = 0; i < 50; i++) if (k.frame(0.1, false, true)) held++;
    expect(held).toBeGreaterThanOrEqual(29);
    expect(held).toBeLessThanOrEqual(30);
    k.frame(0.1, false, false);
    expect(said).toEqual([[5, true]]);
  });

  it('starts every countdown from nothing', () => {
    const { k, said } = wait();
    k.frame(1, false, true);
    k.frame(0, false, false);
    k.frame(2, false, true);
    k.frame(0, false, false);
    expect(said).toEqual([
      [1, false],
      [2, false],
    ]);
  });
});
