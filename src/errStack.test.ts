import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIMITS, parseBatch } from '../server/wire';

const sent = vi.hoisted(() => [] as { name: string; data: Record<string, unknown> }[]);
vi.mock('./collect', () => ({
  collect: (name: string, data: Record<string, unknown>) => void sent.push({ name, data }),
}));
const { cleanStack, sendStack } = await import('./errStack');

afterEach(() => void (sent.length = 0));

const thrown = (stack: string, message = 'boom') => Object.assign(new Error(message), { stack });
const HOST = 'https://games.example/play/tom-42/assets';
/** What our collector keeps of a stack. */
const kept = (stack: string): unknown => {
  const evs = [{ e: 'error_stack', i: 0, s: 1, t: 1, d: { kind: 'js_error', n: 1, stack } }];
  const r = parseBatch(JSON.stringify({ sid: 'abc', v: '1', n: 0, t: 1, evs }));
  return r.ok && r.batch.evs[0].d?.stack;
};

describe('a stack fit to send (P14)', () => {
  it('reads what Chrome, Firefox and Safari write, and keeps names, files, lines and columns only', () => {
    const chrome = thrown(
      `Error: boom\n    at gear (${HOST}/index-Ab_1.js?uid=zz99:12:345)\n    at async Shop.open [as go] (${HOST}/shop.js#x:1:2)\n` +
        `    at new Rider (${HOST}/index-Ab_1.js:3:4)\n    at Object.<anonymous> (${HOST}/a.js:5:6)\n    at ${HOST}/index-Ab_1.js:7:8`,
    );
    expect(cleanStack(chrome)).toBe(
      'gear index-Ab_1.js:12:345 < Shop.open shop.js:1:2 < Rider index-Ab_1.js:3:4 < Object a.js:5:6 < index-Ab_1.js:7:8',
    );
    const firefox = thrown(`gear@${HOST}/index.js:12:345\nopen/<@${HOST}/index.js:1:2\n@${HOST}/index.js:3:4\n`);
    expect(cleanStack(firefox)).toBe('gear index.js:12:345 < open index.js:1:2 < index.js:3:4');
    const safari = thrown(`gear@${HOST}/index.js:12:345\n[native code]\nmodule code@${HOST}/index.js:3:4`);
    expect(cleanStack(safari)).toBe('gear index.js:12:345 < index.js:3:4');
    for (const e of [chrome, firefox, safari]) expect(kept(cleanStack(e))).toBe(cleanStack(e));
  });

  it('lets nothing of the message, the page address or a mail address through', () => {
    const message = `no save for tom@example.com\n    at tom (${HOST}/zz99yy88.js:1:2)\nat ${HOST}/?uid=zz99yy88:3:4`;
    const e = thrown(
      `TypeError: ${message}\n    at f (${HOST}/index.js:9:9)\n    at onclick (${HOST}/?player=zz99yy88:3:4)\n` +
        `    at tom@example.com (${HOST}/index.js:5:5)\n    at eval (eval at g (${HOST}/index.js:1:1), <anonymous>:2:2)`,
      message,
    );
    expect(cleanStack(e)).toBe('f index.js:9:9 < onclick ?:3:4 < index.js:5:5 < ?:2:2');
    expect(kept(cleanStack(e))).toBe(cleanStack(e));
  });

  it('does not take a short message for part of a frame where the engine writes none (Firefox, Safari)', () => {
    expect(cleanStack(thrown(`gear@${HOST}/index.js:1:2`, 'gear'))).toBe('gear index.js:1:2');
    expect(cleanStack(thrown(`gear@${HOST}/index.js:1:2`, 'https'))).toBe('gear index.js:1:2');
  });

  it('is eight frames at most, and always as long as the server takes', () => {
    const line = `    at ${'f'.repeat(32)} (${HOST}/${'a'.repeat(45)}.js:1234567:1234567)`;
    const out = cleanStack(thrown(`Error: boom\n${`${line}\n`.repeat(50)}`));
    expect(out.length).toBeLessThanOrEqual(LIMITS.stack);
    expect(kept(out)).toBe(out);
    expect(cleanStack(thrown(`Error: boom\n${'at f (a.js:1:2)\n'.repeat(50)}`)).split(' < ')).toHaveLength(8);
  });

  it('reads a real one, and says nothing where there is none', () => {
    expect(cleanStack(new Error('x'))).toMatch(/errStack\.test\.ts:\d+:\d+/);
    for (const v of [undefined, null, 'text', { stack: 'at f (a.js:1:2)' }, thrown('Error: boom')])
      expect(cleanStack(v)).toBe('');
    sendStack('js_error', 1, 'text');
    expect(sent).toEqual([]);
    sendStack('js_error', 2, thrown('Error: boom\n at f (a.js:1:2)'));
    expect(sent).toEqual([{ name: 'error_stack', data: { kind: 'js_error', n: 2, stack: 'f a.js:1:2' } }]);
  });
});
