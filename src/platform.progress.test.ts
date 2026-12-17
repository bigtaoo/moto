import { beforeEach, describe, expect, it, vi } from 'vitest';

// §3.3.145: the platform's loading bar (Bridge setGameLoadingProgress). A fake Bridge records the order of
// what the game tells it; vitest runs in node, so `window` is stubbed. The
// boot's own steps, in order around game_ready, are in src/app/boot.test.ts.

async function boot(withProgress = true) {
  vi.resetModules();
  const said: (number | string)[] = [];
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: {},
    platform: { id: 'playgama', on: () => {}, sendMessage: (m: string) => said.push(m) },
    advertisement: { on: () => {} },
    ...(withProgress ? { setGameLoadingProgress: (p: number) => said.push(p) } : {}),
  };
  vi.stubGlobal('window', { bridge });
  const p = await import('./platform');
  await p.initPlatform();
  return { p, said };
}

describe('load progress', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('only rises, whole numbers within 0-100, and reaches 100 before game_ready', async () => {
    const { p, said } = await boot();
    p.loadProgress(10);
    p.loadProgress(10);
    p.loadProgress(5); // never back
    p.loadProgress(49.6);
    p.loadProgress(250);
    p.gameReady();
    expect(said).toEqual([10, 50, 100, 'game_ready']);
  });

  it('brings it to 100 at game_ready when the boot stopped short', async () => {
    const { p, said } = await boot();
    p.loadProgress(90);
    p.gameReady();
    expect(said).toEqual([90, 100, 'game_ready']);
  });

  it('is quiet on a Bridge without it', async () => {
    const { p, said } = await boot(false);
    p.loadProgress(40);
    p.gameReady();
    expect(said).toEqual(['game_ready']);
  });
});
