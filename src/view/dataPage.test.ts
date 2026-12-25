// P10: the data page's buttons (view/dataPage.ts): nothing is deleted on one tap, each says how it went, and the
// page starts over only once the device is clear. The page shell and the work itself are stood in for.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Save } from '../meta';

interface El {
  textContent: string;
  disabled: boolean;
  onclick?: () => void;
}
const at = vi.hoisted(() => ({
  body: '',
  url: 'https://collector.example/forget',
  mail: null as string | null,
  els: {} as Record<string, unknown>,
  forget: true,
  clear: true,
}));
vi.mock('./subpage', () => ({
  openPage: (_app: unknown, _title: string, body: string) => {
    at.body = body;
    at.els = {};
    const get = (sel: string) => {
      const attr = sel.slice(1, -1); // `data-go="clear"`, `data-id`
      return body.includes(attr) ? (at.els[attr] ??= { textContent: '', disabled: false }) : null;
    };
    const all = () => ['records', 'clear'].map((n) => get(`[data-go="${n}"]`)).filter(Boolean);
    return { el: { classList: { add: () => {} }, querySelector: get, querySelectorAll: all }, close: () => {} };
  },
}));
const taps = vi.hoisted(() => ({ sure: false }));
vi.mock('./lab/sure', () => ({ sure: () => taps.sure }));
vi.mock('../legal', () => ({ legal: () => ({ mail: at.mail, pages: false }) }));
const work = vi.hoisted(() => ({ clearDevice: vi.fn(), forgetRecords: vi.fn() }));
vi.mock('../clearDevice', () => ({ ...work, forgetUrl: () => at.url }));

const { openData } = await import('./dataPage');
await (await import('../i18n/about')).loadAbout('en');
const el = (k: string): El => at.els[k] as El;
const open = (over: Partial<typeof at> = {}) => {
  Object.assign(at, { url: 'https://collector.example/forget', mail: null, ...over });
  const save = { uid: 'abcdefgh123' } as Save;
  const reload = vi.fn();
  openData({} as HTMLElement, save, reload);
  return { save, reload };
};
beforeEach(() => (taps.sure = true));
afterEach(() => vi.clearAllMocks());

describe('the data page', () => {
  it('does nothing on the first tap', () => {
    taps.sure = false;
    open();
    el('data-go="records"').onclick?.();
    el('data-go="clear"').onclick?.();
    expect(work.forgetRecords).not.toHaveBeenCalled();
    expect(work.clearDevice).not.toHaveBeenCalled();
  });

  it('shows the id, and the new one once the records are asked to be deleted', async () => {
    const { save } = open();
    expect(at.body).toContain('abcdefgh123');
    work.forgetRecords.mockImplementation(async (s: Save) => ((s.uid = 'new00000000'), true));
    el('data-go="records"').onclick?.();
    expect(el('data-go="clear"').disabled).toBe(true);
    await vi.waitFor(() => expect(el('data-say="records"').textContent).toMatch(/deletes tonight/));
    expect(el('data-id').textContent).toBe(save.uid);
    expect(el('data-go="clear"').disabled).toBe(false);
  });

  it('says so when the collector did not take it', async () => {
    open();
    work.forgetRecords.mockResolvedValue(false);
    el('data-go="records"').onclick?.();
    await vi.waitFor(() => expect(el('data-say="records"').textContent).toMatch(/didn't work/));
  });

  it('starts the page over when the device is clear, and not when it is not', async () => {
    const { reload } = open();
    work.clearDevice.mockResolvedValue(false);
    el('data-go="clear"').onclick?.();
    await vi.waitFor(() => expect(el('data-say="clear"').textContent).toMatch(/try again/));
    expect(reload).not.toHaveBeenCalled();
    work.clearDevice.mockResolvedValue(true);
    el('data-go="clear"').onclick?.();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
  });

  it('offers no records to delete in a build with no collector, and an address only where there is one', () => {
    open({ url: '' });
    expect(at.body).not.toMatch(/data-go="records"|write to/);
    open({ mail: 'someone@example.com' });
    expect(at.body).toContain('write to someone@example.com');
  });
});
