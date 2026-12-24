// §3.3.209 (audit item 17): `?len=500` cut every race to half a kilometre in the published build, and paid it in
// full. The address speaks to the game only on the dev server, or with `?bot`, which earns nobody anything.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { debugParams } from './debugParams';

const at = (query: string, dev = false) => debugParams(new URLSearchParams(query), dev);

const ASK = 'len=500&mp=quick&go=5&relay=ws://x';

it('the published build takes no race length and no multiplayer race from the address', () => {
  expect(at(ASK).toString()).toBe('');
});

it('a bot run and the dev server do', () => {
  expect(at(`bot&${ASK}`).get('len')).toBe('500');
  expect(at(ASK, true).get('mp')).toBe('quick');
});

it('main.ts reads none of them past it', () => {
  const src = readFileSync(new URL('./main.ts', import.meta.url), 'utf8');
  for (const key of ['len', 'mp', 'go', 'relay']) {
    expect(src).not.toContain(`params.get('${key}')`);
    expect(src).not.toContain(`params.has('${key}')`);
  }
});
