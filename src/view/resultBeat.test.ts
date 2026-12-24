// S09, §3.3.210: a banner over the results card stands on the blue route sign, off the place and the money.
import { describe, expect, it, vi } from 'vitest';

vi.mock('./audio', () => ({ sfx: { pickup: () => {} } }));
const { Beats } = await import('./resultBeat');

const box = { setAttribute: () => {}, className: '' };
vi.stubGlobal('document', { createElement: () => box });
const make = (): InstanceType<typeof Beats> => new Beats({ appendChild: (e: unknown) => e } as unknown as HTMLElement);

describe('where a banner stands', () => {
  it('is on the route sign, so that neither the place nor the money is behind it', () => {
    const route = { append: vi.fn() };
    const card = { querySelector: (s: string) => (s === '.route' ? route : null), append: vi.fn(), prepend: vi.fn() };
    make().mount(card as unknown as HTMLElement);
    expect(route.append).toHaveBeenCalledWith(box);
    expect(card.append).not.toHaveBeenCalled();
    expect(card.prepend).not.toHaveBeenCalled();
  });
});
