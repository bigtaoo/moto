// §3.3.209 (audit item 21): a hunt whose rules (./hunt.ts, a chunk's) were never loaded used to turn into an
// ordinary race without a word. This file must not import them.
import { expect, it } from 'vitest';
import { hunting } from './hunting';
import { World } from './world';

const hunt = { who: 1, hp: 30 };

it('a hunt without its rules is refused, not run as a race', () => {
  expect(hunting.rules).toBeUndefined();
  expect(() => new World({ seed: 7, hunt })).toThrow('hunt');
});

it('where a hunt never counted it still does not', () => {
  expect(new World({ seed: 7, chase: true, hunt }).hunt).toBeUndefined();
  expect(new World({ seed: 7, even: true, hunt }).hunt).toBeUndefined();
});
