// X06: a picture read off the graphics card by hand has to be the one its canvas would have given.
import { expect, it } from 'vitest';
import { upright } from './gpuFree';

it('turns the rows over and takes the solidity out of the colours', () => {
  const px = new Uint8Array([
    ...[10, 20, 30, 255], // below, left: solid
    ...[64, 32, 0, 128], // below, right: half there
    ...[0, 0, 0, 0], // above, left: nothing
    ...[255, 255, 255, 255],
  ]);
  const out = new Uint8ClampedArray(16);
  upright(px, out, 2);
  expect([...out]).toEqual([0, 0, 0, 0, 255, 255, 255, 255, 10, 20, 30, 255, 128, 64, 0, 128]);
});
