import { describe, expect, it } from 'vitest';
import { shy } from './shy';

describe('long names on tiles', () => {
  it('may break where the language breaks them, and only there', () => {
    expect(shy('Teamkollege')).toBe('Team\u00adkollege');
    expect(shy('Einkaufswagen').replace('\u00ad', '')).toBe('Einkaufswagen');
    expect(shy('Klo-Rakete')).toBe('Klo-Rakete');
  });
});
