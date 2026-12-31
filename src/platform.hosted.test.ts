import { beforeEach, describe, expect, it, vi } from 'vitest';

// §3.3.274: `hosted()` says a platform's page holds the game. The settings' second page (src/view/moreOpts.ts)
// reads it to leave full screen to the platform's own button; the real page is checked in the smoke
// (scripts/smoke/dare.mjs with a Bridge, scripts/smoke/screens.mjs without).

async function boot(id: string | null) {
  vi.resetModules();
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: {},
    platform: { id, on: () => {} },
    advertisement: { on: () => {} },
  };
  vi.stubGlobal('window', id === null ? {} : { bridge });
  vi.stubGlobal('location', { search: '' });
  const p = await import('./platform');
  await p.initPlatform();
  return p;
}

describe('hosted', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('is true on a platform', async () => {
    expect((await boot('playgama')).hosted()).toBe(true);
    expect((await boot('qa_tool')).hosted()).toBe(true);
  });

  it("is false on the Bridge's mock platform: our own site, a local run", async () => {
    expect((await boot('mock')).hosted()).toBe(false);
  });

  it('is false without a Bridge', async () => {
    expect((await boot(null)).hosted()).toBe(false);
  });

  it('is false when the Bridge failed to start', async () => {
    vi.resetModules();
    const bridge = {
      initialize: () => Promise.reject(new Error('no')),
      EVENT_NAME: {},
      platform: { id: 'playgama', on: () => {} },
      advertisement: { on: () => {} },
    };
    vi.stubGlobal('window', { bridge });
    vi.stubGlobal('location', { search: '' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const p = await import('./platform');
    await p.initPlatform();
    expect(p.hosted()).toBe(false);
  });
});
