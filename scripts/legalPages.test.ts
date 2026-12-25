// P11: what a build is told in private (scripts/legalPages.ts): nothing unless the variable is there and is an
// address, and then the game knows only that.
import { describe, expect, it } from 'vitest';
import { legalFacts } from './legalPages';

describe('what the game is told', () => {
  it('is nothing when the build was given nothing, or something that is no address', () => {
    for (const LEGAL_EMAIL of [undefined, '', '  ', '{{email}}', 'nobody', 'a@b', 'a@b.c?cc=d@e.f', '"><b>@x.org'])
      expect(legalFacts({ LEGAL_EMAIL }), String(LEGAL_EMAIL)).toEqual({ mail: null });
  });

  it('is the address, trimmed', () => {
    expect(legalFacts({ LEGAL_EMAIL: ' some.one+game@example.co.uk ' })).toEqual({
      mail: 'some.one+game@example.co.uk',
    });
  });
});
