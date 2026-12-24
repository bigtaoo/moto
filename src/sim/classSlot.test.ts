// §3.3.213: the rules of the licence classes from C up are a chunk's (./classParts.ts), as the hunt's are. A world
// asked for one before they are in is refused, not run as a plain race. This file must not import them.
import { expect, it } from 'vitest';
import { classSlot } from './classSlot';
import { World } from './world';

it('a class whose rules are not in is refused, not run without them', () => {
  expect(classSlot.parts).toBeUndefined();
  for (const cls of [1, 5, 6]) expect(() => new World({ seed: 7, cls }), `class ${cls}`).toThrow('class rules');
  expect(() => new World({ seed: 7, cls: 3, boss: true, twin: true })).toThrow('class rules');
});

it('a race that has none of them does not ask', () => {
  for (const cls of [undefined, 0, 2, 3, 4]) expect(new World({ seed: 7, cls }).rain, `class ${cls}`).toBeUndefined();
  // the same race for everybody, and a free race on the road alone, never count a class's rules
  expect(new World({ seed: 7, cls: 5, even: true }).wrong).toBeUndefined();
  expect(new World({ seed: 7, cls: 1, road: 5 }).rain).toBeUndefined();
});
