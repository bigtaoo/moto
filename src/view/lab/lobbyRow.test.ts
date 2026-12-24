// §3.3.217: a department that opened on this race can be gone into from the results card, not only read about.
import { describe, expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';
import type { RowCtx } from '../../lab/core/dept';
import { parseSave } from '../../meta';

const went = vi.hoisted(() => [] as unknown[]);
vi.mock('../../lab/core/open', () => ({
  openDept: (id: string, save: unknown, app: unknown) => {
    went.push([id, save, app]);
    return Promise.resolve(true);
  },
}));

interface Button {
  dataset: { dept: string };
  disabled: boolean;
  onclick?: () => void;
}
class El {
  className = '';
  innerHTML = '';
  private buttons: Button[] | null = null;
  querySelectorAll(): Button[] {
    this.buttons ??= [...this.innerHTML.matchAll(/<button data-dept="(\w+)"/g)].map((m) => ({
      dataset: { dept: m[1] },
      disabled: false,
    }));
    return this.buttons;
  }
}
const app = {};
vi.stubGlobal('document', { createElement: () => new El(), getElementById: () => app });
const { row } = await import('./lobbyRow');
await loadWords('lobby');

const save = parseSave(null);
const of = (note: unknown): El | null => row({ save, note } as unknown as RowCtx) as unknown as El | null;

describe('the results card’s line on what opened', () => {
  it('has a button for each department, and it goes there', async () => {
    const [a, b] = (of(['gear', 'box']) as El).querySelectorAll();
    b.onclick?.();
    expect(went).toEqual([['box', save, app]]);
    expect([a.disabled, b.disabled]).toEqual([false, true]); // a second tap would open it twice
    await Promise.resolve();
    await Promise.resolve();
    expect(b.disabled).toBe(false);
  });

  it('is not there when nothing opened', () => {
    expect([of(undefined), of([])]).toEqual([null, null]);
  });
});
