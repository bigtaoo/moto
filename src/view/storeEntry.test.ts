// §3.3.264: the store's steps begin with `entry`, however soon the bag is pressed. It was told only by the lobby's
// chunk, which comes a moment after the card: a press before that sent `offer` and `start` with no `entry`.
import { beforeEach, expect, it, vi } from 'vitest';
import { parseSave } from '../meta';

const h = vi.hoisted(() => ({ sent: [] as string[] }));
vi.mock('../funnel', () => ({
  event: (n: string, p: { step: string; via?: string }) => n === 'iap' && h.sent.push(`${p.step} ${p.via}`),
}));
vi.mock('../platformPay', async (real) => ({
  ...(await real<object>()),
  catalog: () => Promise.resolve({ cash_pack_small: '$0.99' }),
}));
// a page nothing is drawn on: the words never come
vi.mock('../i18n/late', async (real) => ({ ...(await real<object>()), loadLate: () => new Promise(() => {}) }));
vi.mock('./subpage', () => ({
  openPage: () => ({ el: { isConnected: true, querySelector: () => null, querySelectorAll: () => [] }, close() {} }),
}));
vi.stubGlobal('document', { querySelector: () => ({}) });

beforeEach(() => {
  h.sent = [];
  vi.resetModules();
});
const opened = async (via?: 'lobby') => {
  const { openStore } = await import('./storePage');
  openStore({} as HTMLElement, parseSave(null), () => {}, via);
  await vi.waitUntil(() => h.sent.some((s) => s.startsWith('offer')), { timeout: 25_000 });
};

it('tells of the way in before the offer, though nothing has said yet that it was seen', async () => {
  await opened();
  expect(h.sent).toEqual(['entry title', 'offer title']);
});

it('tells of it once, whichever is first', async () => {
  const { storeSeen } = await import('./storeSeen');
  storeSeen('lobby');
  await opened('lobby');
  expect(h.sent).toEqual(['entry lobby', 'offer lobby']);
});
