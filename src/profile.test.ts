import { describe, expect, it } from 'vitest';
import { favRide, newProf, readProf } from './profile';
import { countRace } from './profileCount';

describe('profile counts', () => {
  it('keeps the best place per division, the longest chain, the rides and head to head', () => {
    const p = newProf();
    countRace(p, { place: 3, div: 1, ride: 2, chain: 4, places: [3, 1, 5, 0] });
    countRace(p, { place: 2, div: 1, ride: 2, chain: 1, places: [2, 4, 1, 3] });
    countRace(p, { place: 5, div: 0, ride: 0, chain: 0, places: [5, 2] });
    expect(p.place.slice(0, 2)).toEqual([5, 2]);
    expect(p.chain).toBe(4);
    expect(favRide(p)).toBe(2);
    // rider 1: behind 1st race, ahead 2nd, behind 3rd; rider 2: ahead, behind; rider 3: ahead of a non-finisher, ahead
    expect([p.ahead[1], p.behind[1]]).toEqual([1, 2]);
    expect([p.ahead[2], p.behind[2]]).toEqual([1, 1]);
    expect([p.ahead[3], p.behind[3]]).toEqual([2, 0]);
  });

  it('reads junk as zeros and an array of the wrong length cut or padded', () => {
    const p = readProf({ chain: 'x', place: [1, -2], rode: 'no', ahead: [0, 3, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9] });
    expect(p.chain).toBe(0);
    expect(p.place[0]).toBe(1);
    expect(p.place[1]).toBe(0);
    expect(p.rode.every((n) => n === 0)).toBe(true);
    expect(p.ahead.length).toBe(newProf().ahead.length);
    expect(favRide(p)).toBe(-1);
  });
});
