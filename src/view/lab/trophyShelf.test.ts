// G14: the shelf has a WebGL context of its own, so what it must do is let go: no frame asked for once the trophies
// stand, and nothing left when the page is closed.
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const gl = vi.hoisted(() => ({
  works: true,
  name: 'Adreno 610',
  draws: 0,
  freed: [] as string[],
  scene: null as unknown,
}));
vi.mock('../gpuFree', () => ({
  mark: () => () => true,
  once: (_: unknown, f: () => void) => f(),
  whenFree: (f: () => void) => f(),
}));
vi.mock('../drawn', () => ({ drawn: () => {} }));
vi.mock('../inTurn', () => ({ after: (f: () => void) => void requestAnimationFrame(f) }));
vi.mock('three', async (real) => {
  class WebGLRenderer {
    debug = {};
    domElement = new Canvas();
    constructor() {
      if (!gl.works) throw new Error('no WebGL');
    }
    getContext = () => ({ getExtension: () => null, getParameter: () => gl.name, RENDERER: 1 });
    setPixelRatio(): void {}
    setSize(): void {}
    /** The shaders are ready at once here. */
    // biome-ignore lint/suspicious/noThenProperty: a promise that does not wait, so a test can count frames
    compileAsync = () => ({ then: (f: () => void) => f() });
    render(scene: unknown): void {
      gl.scene = scene;
      gl.draws++;
    }
    dispose = () => gl.freed.push('renderer');
    forceContextLoss = () => gl.freed.push('context');
  }
  return { ...(await real<typeof THREE>()), WebGLRenderer };
});

type Heard = Record<string, (e: { clientX: number }) => void>;
class Canvas {
  heard: Heard = {};
  addEventListener = (k: string, f: Heard[string]) => {
    this.heard[k] = f;
  };
  removeEventListener = (k: string) => {
    delete this.heard[k];
  };
  getBoundingClientRect = () => ({ left: 0, width: 500 });
  remove = () => gl.freed.push('canvas');
}

let now = 0;
let frames: ((t: number) => void)[] = [];
vi.stubGlobal('window', { devicePixelRatio: 2 });
vi.stubGlobal('matchMedia', () => ({ matches: false }));
vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => frames.push(f));
vi.stubGlobal('cancelAnimationFrame', () => {
  frames = [];
});
vi.stubGlobal(
  'ResizeObserver',
  class {
    f: () => void;
    constructor(f: () => void) {
      this.f = f;
    }
    observe(): void {
      this.f();
    }
    disconnect(): void {
      gl.freed.push('observer');
    }
  },
);
vi.spyOn(performance, 'now').mockImplementation(() => now);

const { mount } = await import('./trophyShelf');

/** Run frames 16 ms apart until none is asked for; how many there were. */
const settle = (): number => {
  let n = 0;
  while (frames.length && n < 1000) {
    now += 16;
    const f = frames;
    frames = [];
    for (const g of f) g(now);
    n++;
  }
  return n;
};
const box = () => {
  const at = { clientWidth: 500, clientHeight: 130, isConnected: true, canvas: null as Canvas | null };
  return {
    ...at,
    replaceChildren: (c: Canvas) => (at.canvas = c),
    get canvas() {
      return at.canvas;
    },
  };
};
const put = (lv: number, lost = () => {}) => {
  const at = box();
  return { at, stop: mount(at as unknown as HTMLElement, lv, false, lost) };
};

beforeEach(() => {
  gl.works = true;
  gl.name = 'Adreno 610';
  gl.freed = [];
  frames = [];
});

describe('the shelf', () => {
  it('is made a trophy a frame, and takes the place of the flat one only when it is whole (X06)', () => {
    const { at, stop } = put(50);
    const drawn = gl.draws;
    for (let i = 0; i < 5; i++) {
      expect(frames).toHaveLength(1);
      frames.shift()?.(now);
      expect(at.canvas).toBeNull();
    }
    expect(gl.draws).toBe(drawn);
    frames.shift()?.(now);
    expect(at.canvas).not.toBeNull();
    stop?.();
  });

  it('lets go of a shelf that is only half made', () => {
    const { at, stop } = put(50);
    for (let i = 0; i < 3; i++) frames.shift()?.(now);
    stop?.();
    expect(gl.freed.sort()).toEqual(['canvas', 'context', 'observer', 'renderer']);
    expect(settle()).toBe(0);
    expect(at.canvas).toBeNull();
  });

  it('draws while a trophy moves and then stops asking for frames', () => {
    const { at, stop } = put(20);
    expect(settle()).toBeLessThan(60);
    const still = gl.draws;
    expect(settle()).toBe(0);
    at.canvas?.heard.click({ clientX: 450 }); // the fifth, not won yet
    expect(frames).toHaveLength(0);
    at.canvas?.heard.click({ clientX: 50 }); // the first turns once
    expect(settle()).toBeGreaterThan(10);
    expect(gl.draws).toBeGreaterThan(still);
    expect(frames).toHaveLength(0);
    stop?.();
  });

  it('lets go of everything it made, once, and a frame in flight is dropped', () => {
    const { stop } = put(50);
    settle();
    const seen = new Set<string>();
    (gl.scene as THREE.Scene).traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.addEventListener('dispose', () => seen.add(o.uuid));
      o.material.addEventListener('dispose', () => seen.add('material'));
      o.material.gradientMap.addEventListener('dispose', () => seen.add('ramp'));
    });
    stop?.();
    stop?.();
    expect(seen.size).toBe(7);
    expect(gl.freed.sort()).toEqual(['canvas', 'context', 'observer', 'renderer']);
    expect(frames).toHaveLength(0);
  });

  it('stops by itself when its box is off the page, and gives the flat one back when the context is lost', () => {
    const a = put(50);
    a.at.isConnected = false;
    settle();
    expect(gl.freed).toContain('context');
    const lost = vi.fn();
    const b = put(50, lost);
    settle();
    b.at.canvas?.heard.webglcontextlost({ clientX: 0 });
    expect(lost).toHaveBeenCalledOnce();
    expect(settle()).toBe(0);
  });

  it('is not there without WebGL, nor on a processor pretending', () => {
    gl.name = 'Google SwiftShader';
    expect(put(50).stop).toBeNull();
    expect(gl.freed).toContain('context');
    gl.works = false;
    expect(put(50).stop).toBeNull();
  });
});
