import { describe, expect, it } from 'vitest';
import { keyOf } from './input';
import { setKeyset } from './keyset';

// S01: the game's keys on non-Latin and non-QWERTY layouts. Each case is what the browser reports for that
// layout: `code` is the key's spot on a US keyboard, `key` what it types there.

describe('keys by position', () => {
  const at = (code: string, key: string) => keyOf({ code, key });

  it('US QWERTY', () => {
    expect([at('KeyA', 'a'), at('KeyD', 'd'), at('KeyS', 's'), at('KeyJ', 'j'), at('Space', ' ')]).toEqual([
      'a',
      'd',
      's',
      'j',
      ' ',
    ]);
    expect(at('KeyA', 'A')).toBe('a'); // Shift or Caps Lock held
  });

  it('French AZERTY: the A spot steers left, and so does the key marked A', () => {
    expect(at('KeyA', 'q')).toBe('a');
    expect(at('KeyQ', 'a')).toBe('a');
    expect(at('KeyD', 'd')).toBe('d');
    expect(at('KeyS', 's')).toBe('s');
    expect(at('KeyW', 'z')).toBe('z'); // none of ours
  });

  it('Russian ЙЦУКЕН', () => {
    expect([
      at('KeyA', 'ф'),
      at('KeyD', 'в'),
      at('KeyS', 'ы'),
      at('KeyJ', 'о'),
      at('KeyT', 'е'),
      at('KeyP', 'з'),
    ]).toEqual(['a', 'd', 's', 'j', 't', 'p']);
  });

  it('Thai Kedmanee', () => {
    expect([
      at('KeyA', 'ฟ'),
      at('KeyD', 'ก'),
      at('KeyS', 'ห'),
      at('KeyJ', '่'),
      at('KeyT', 'ะ'),
      at('KeyP', 'ย'),
    ]).toEqual(['a', 'd', 's', 'j', 't', 'p']);
  });

  it('Korean 2-set, typed or held by the IME', () => {
    expect([
      at('KeyA', 'ㅁ'),
      at('KeyD', 'ㅇ'),
      at('KeyS', 'ㄴ'),
      at('KeyJ', 'ㅓ'),
      at('KeyT', 'ㅅ'),
      at('KeyP', 'ㅔ'),
    ]).toEqual(['a', 'd', 's', 'j', 't', 'p']);
    expect(at('KeyA', 'Process')).toBe('a');
  });

  it('arrows and Space are the same everywhere; a browser with no code falls back to the key', () => {
    expect([at('ArrowLeft', 'ArrowLeft'), at('ArrowDown', 'ArrowDown'), at('Space', ' ')]).toEqual([
      'arrowleft',
      'arrowdown',
      ' ',
    ]);
    expect(keyOf({ key: 'D' })).toBe('d');
    expect(keyOf({ code: '', key: 'ArrowRight' })).toBe('arrowright');
  });

  // S11: the second preset moves slap, brake and taunt to Z X C and leaves the letters of the first unused
  it('Z X C preset, and back', () => {
    setKeyset(1);
    try {
      expect([at('KeyZ', 'z'), at('KeyX', 'x'), at('KeyC', 'c')]).toEqual(['j', 's', 't']);
      expect([at('KeyA', 'a'), at('KeyD', 'd'), at('KeyS', 's'), at('KeyJ', 'j'), at('KeyT', 't')]).toEqual([
        '',
        '',
        '',
        '',
        '',
      ]);
      expect([at('ArrowLeft', 'ArrowLeft'), at('Space', ' '), at('KeyP', 'p')]).toEqual(['arrowleft', ' ', 'p']);
    } finally {
      setKeyset(0);
    }
    expect([at('KeyA', 'a'), at('KeyJ', 'j'), at('KeyZ', 'z')]).toEqual(['a', 'j', 'z']);
  });
});
