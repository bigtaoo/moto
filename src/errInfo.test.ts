import { describe, it, expect } from 'vitest';
import { errInfo, firstFrame, redact } from './errInfo';
import { LIMITS } from '../server/wire';

describe('error details', () => {
  it('takes the first frame of a V8 stack, file name only', () => {
    const stack =
      'TypeError: x is undefined\n    at Hud.update (https://games.example.com/g/123/assets/index-Ab12.js?player=42#x:1:4567)\n    at frame (https://h/assets/index-Ab12.js:1:99)';
    expect(firstFrame(stack)).toBe('Hud.update index-Ab12.js:1:4567');
  });

  it('takes the first frame of a Firefox or Safari stack', () => {
    expect(firstFrame('update@https://h.example/a/index-Q.js:1:200\nframe@https://h.example/a/index-Q.js:1:9')).toBe(
      'update index-Q.js:1:200',
    );
  });

  it('copes with anonymous frames and no stack', () => {
    expect(firstFrame('Error: boom\n    at https://h/x/index-Q.js:3:7')).toBe('index-Q.js:3:7');
    expect(firstFrame(undefined)).toBeUndefined();
    expect(firstFrame('no frames here')).toBeUndefined();
  });

  it('strips addresses and e-mails out of a message', () => {
    expect(redact('Failed to fetch https://cdn.example.com/p/lang-zh.js?token=secret')).toBe(
      'Failed to fetch lang-zh.js',
    );
    expect(redact('no player a.b@example.org here')).toBe('no player <email> here');
  });

  it('fits the collector: message and frame under its value limit', () => {
    const e = new Error('x'.repeat(500));
    e.stack = `Error\n    at ${'f'.repeat(200)} (https://h/${'p'.repeat(200)}.js:1:2)`;
    const r = errInfo(e);
    expect(r.msg.length).toBeLessThanOrEqual(LIMITS.value);
    expect(r.at!.length).toBeLessThanOrEqual(LIMITS.value);
  });

  it('falls back to the event message and position when nothing with a stack was thrown', () => {
    expect(
      errInfo(null, { message: 'Script error.', filename: 'https://h/a/index-Q.js?x=1', lineno: 1, colno: 5 }),
    ).toEqual({
      msg: 'Script error.',
      at: 'index-Q.js:1:5',
    });
    expect(errInfo('a string reason')).toEqual({ msg: 'a string reason' });
    expect(errInfo({})).toEqual({ msg: 'object' });
  });
});
