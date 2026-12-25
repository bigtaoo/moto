// §3.3.209 (audit item 17): `?len=500` cut every race to half a kilometre in the published build, and paid it in
// full. The address speaks to the game only on the dev server, or with `?bot`, which earns nobody anything.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { debugParams, loopback } from './debugParams';

const at = (query: string, dev = false) => debugParams(new URLSearchParams(query), dev);

const ASK = 'len=500&mp=quick&go=5&relay=ws://x';

it('the published build takes no race length and no multiplayer race from the address', () => {
  expect(at(ASK).toString()).toBe('');
});

it('a bot run and the dev server do', () => {
  expect(at(`bot&${ASK}`).get('len')).toBe('500');
  expect(at(ASK, true).get('mp')).toBe('quick');
});

it('a build served from this machine by number is the dev server too, and no other host is (§3.3.177)', () => {
  expect(loopback('127.0.0.1')).toBe(true);
  expect(loopback('[::1]')).toBe(true);
  for (const host of ['localhost', 'playgama.com', 'dummybrawl.gamestao.com', '127.0.0.1.example.com', '10.0.0.5', ''])
    expect(loopback(host)).toBe(false);
});

it('main.ts reads none of them past it', () => {
  const src = readFileSync(new URL('./main.ts', import.meta.url), 'utf8');
  for (const key of ['len', 'mp', 'go', 'relay']) {
    expect(src).not.toContain(`params.get('${key}')`);
    expect(src).not.toContain(`params.has('${key}')`);
  }
});
