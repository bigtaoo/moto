// G14: the shelf in the trophy room, five trophies built from parts and coloured per vertex like everything else
// (../toon.ts). It has a WebGL context of its own, for as long as the page is up: nothing here is shared with the
// race, so closing it frees all of it. It is drawn when something changed and not otherwise -- the trophies drop
// in, one that is tapped turns once, and between those there is no frame asked for.
// X06: it is made a step a frame (the context, each trophy, the shaders), so that no one of them holds a tap up; until
// it has been drawn whole the page keeps the flat shelf it has.

import * as THREE from 'three';
import { drawn } from '../drawn';
import { mark, once, whenFree } from '../gpuFree';
import { after } from '../inTurn';
import { reached, TROPHY_AT } from '../../lab/trophy/table';
import { isSoftware } from '../quality';
import { ball, rbox } from '../rider';
import { Kit, toonMaterial, toonRamp } from '../toon';

const DARK = 0x2c2f36;
const STEEL = 0xa9b1ba;
const GOLD = 0xffc531;
const WHITE = 0xf6f6f0;
const ORANGE = 0xff7a1a;
const RED = 0xd8432f;
const BLUE = 0x2a5bb8;
/** A trophy still to come is there in plaster. */
const PLASTER = 0xd9d4c6;

const cyl = (r1: number, r2: number, h: number, n = 16) => new THREE.CylinderGeometry(r1, r2, h, n);
const ring = (r: number, t: number) => new THREE.TorusGeometry(r, t, 8, 20);

type Paint = (c: number) => number;
/** Each stands on y = 0.16, its foot's top, and is about 0.75 tall. */
const TROPHIES: readonly ((k: Kit, p: Paint, got: boolean) => void)[] = [
  // the cone somebody always hits
  (k, p) => {
    k.add(rbox(0.44, 0.05, 0.44, 0.02), p(ORANGE), { at: [0, 0.19, 0] })
      .add(cyl(0.05, 0.17, 0.52), p(ORANGE), { at: [0, 0.47, 0] })
      .add(cyl(0.1, 0.133, 0.13), p(WHITE), { at: [0, 0.45, 0], ink: false })
      .add(cyl(0.067, 0.087, 0.08), p(WHITE), { at: [0, 0.6, 0], ink: false })
      .add(ball(0.06, 10), p(GOLD), { at: [0, 0.76, 0] });
  },
  // a frying pan stood on its handle
  (k, p, got) => {
    k.add(rbox(0.08, 0.34, 0.05, 0.02), p(DARK), { at: [0, 0.32, 0] })
      .add(cyl(0.25, 0.21, 0.09, 24).rotateX(Math.PI / 2), p(STEEL), { at: [0, 0.68, 0] })
      .add(cyl(0.2, 0.2, 0.01, 24).rotateX(Math.PI / 2), p(DARK), { at: [0, 0.68, 0.046], ink: false });
    if (got) k.decal(0.09, GOLD, { at: [0, 0.68, 0.056] });
  },
  // the wheel that came off and kept going
  (k, p) => {
    k.add(cyl(0.05, 0.09, 0.16), p(STEEL), { at: [0, 0.23, 0] })
      .add(ring(0.2, 0.065), p(DARK), { at: [0, 0.55, 0] })
      .add(cyl(0.15, 0.15, 0.05, 20).rotateX(Math.PI / 2), p(GOLD), { at: [0, 0.55, 0] })
      .add(ball(0.05, 10), p(DARK), { at: [0, 0.55, 0.04], ink: false });
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        k.add(rbox(0.24 - i * 0.05, 0.055, 0.05, 0.02), p(WHITE), {
          at: [s * (0.33 - i * 0.02), 0.72 - i * 0.075, -0.03],
          rot: [0, 0, s * 0.4],
        });
  },
  // the dummy's head
  (k, p, got) => {
    k.add(cyl(0.07, 0.1, 0.16), p(DARK), { at: [0, 0.24, 0] })
      .add(ball(0.25, 18), p(GOLD), { at: [0, 0.57, 0], scale: [0.92, 1.12, 0.95] })
      .add(cyl(0.05, 0.05, 0.5, 10).rotateZ(Math.PI / 2), p(DARK), { at: [0, 0.57, 0] });
    if (got) k.decal(0.11, WHITE, { at: [0, 0.6, 0.243] });
  },
  // the whole dummy, landed the way it lands, a cup in one hand all the same
  (k, p, got) => {
    k.add(ball(0.12, 14), p(GOLD), { at: [0, 0.27, 0] })
      .add(rbox(0.24, 0.27, 0.16, 0.05), p(GOLD), { at: [0, 0.5, 0] })
      .add(rbox(0.25, 0.05, 0.17, 0.01), p(DARK), { at: [0, 0.6, 0], ink: false });
    if (got) k.decal(0.065, WHITE, { at: [0, 0.48, 0.085] });
    const limb = (at: [number, number, number], len: number, rot: number) =>
      k.add(rbox(0.085, len, 0.085, 0.035), p(GOLD), { at, rot: [0, 0, rot] });
    limb([-0.13, 0.76, 0], 0.32, 0.35);
    limb([0.14, 0.75, 0], 0.32, -0.6);
    limb([-0.22, 0.36, 0.02], 0.28, -0.9);
    limb([0.24, 0.5, 0.02], 0.26, -1.2);
    k.add(rbox(0.12, 0.08, 0.17, 0.03), p(RED), { at: [-0.19, 0.93, 0.03] })
      .add(rbox(0.12, 0.08, 0.17, 0.03), p(RED), { at: [0.25, 0.9, 0.03] })
      .add(cyl(0.075, 0.03, 0.1, 12), p(STEEL), { at: [0.38, 0.62, 0.02] })
      .add(cyl(0.02, 0.04, 0.06, 10), p(STEEL), { at: [0.38, 0.55, 0.02] });
  },
];

/** A trophy with its foot, as one geometry. */
function build(i: number, got: boolean): THREE.BufferGeometry {
  const k = new Kit(0.018);
  const p: Paint = (c) => (got ? c : PLASTER);
  k.add(rbox(0.46, 0.13, 0.34, 0.03), p(BLUE), { at: [0, 0.07, 0] }).add(rbox(0.26, 0.06, 0.02, 0.005), p(GOLD), {
    at: [0, 0.07, 0.17],
    ink: false,
  });
  TROPHIES[i](k, p, got);
  return k.build();
}

const GAP = 1.06;
const DROP = 480;
const STAGGER = 90;
const TURN = 900;

/** What a trophy does until `until`: comes down with a small bounce, or turns round once. */
interface Move {
  from: number;
  span: number;
  turn: boolean;
}

/** Up from the shelf at `t` (0 to 1) of a drop: it falls, and hops once. */
const height = (t: number): number => (t < 0.6 ? 1.1 * (1 - (t / 0.6) ** 2) : 0.4 * (t - 0.6) * (1 - t) * 4);
const ease = (t: number): number => t * t * (3 - 2 * t);

const ratio = (): number => Math.min(2, window.devicePixelRatio || 1);

/** A canvas with its context on it, which costs as much as the renderer: a task of its own, before `mount` (X06). */
export type Bare = { canvas: HTMLCanvasElement; context: WebGL2RenderingContext };
export function bare(at: HTMLElement): Bare | null {
  const canvas = document.createElement('canvas');
  // the size `resize` will ask for: to size it later is one more wait for the graphics card
  canvas.width = Math.floor(at.clientWidth * ratio());
  canvas.height = Math.floor(at.clientHeight * ratio());
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  return context && { canvas, context };
}

/**
 * Put the shelf into `at`, in place of what is there once it can be drawn. Returns what takes it down again, or null
 * where there is no WebGL to draw it with (or only a processor pretending: `soft` lets that through, for the
 * screenshots). `lost` is called if the browser takes the context away.
 */
export function mount(
  at: HTMLElement,
  lv: number,
  soft: boolean,
  lost: () => void,
  on: Bare | null = null,
): (() => void) | null {
  let gl: THREE.WebGLRenderer;
  try {
    gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, ...on });
  } catch {
    return null;
  }
  const ctx = gl.getContext() as WebGL2RenderingContext;
  const free = (): void => {
    gl.dispose();
    // to give the context back is to wait for all that was asked of it
    once(mark(ctx), () => {
      gl.forceContextLoss();
      gl.domElement.remove();
    });
  };
  const info = ctx.getExtension('WEBGL_debug_renderer_info');
  if (!soft && isSoftware(String(ctx.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : ctx.RENDERER) ?? ''))) {
    free();
    return null;
  }
  // the first drawing asks for this one, and to be told is to wait for the graphics card: here it is free
  ctx.getExtension('EXT_texture_filter_anisotropic');
  gl.setPixelRatio(ratio());
  gl.debug.checkShaderErrors = import.meta.env.DEV; // to ask for them is to wait for the graphics card
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 5, 4);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9080, 2.4), sun);
  // the light bands are the race's own texture: a copy, so that this context leaves nothing on it
  const ramp = toonRamp().clone();
  ramp.needsUpdate = true;
  const mat = toonMaterial({ vertexColors: true, gradientMap: ramp });
  const got = reached(TROPHY_AT, lv);
  const all: THREE.Mesh[] = [];
  const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 100);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moves: (Move | null)[] = TROPHIES.map(() => null);
  let frame = 0;
  let up = false;
  let down = false;

  const stop = (): void => {
    if (down) return;
    down = true;
    cancelAnimationFrame(frame);
    size.disconnect();
    gl.domElement.removeEventListener('webglcontextlost', gone);
    // not in the tap that closes the page
    whenFree(() => {
      for (const m of all) m.geometry.dispose();
      mat.dispose();
      ramp.dispose();
      free();
    });
  };
  const gone = (): void => {
    stop();
    lost();
  };
  const draw = (): void => {
    frame = 0;
    if (down) return;
    if (!at.isConnected) return stop();
    const now = performance.now();
    all.forEach((m, i) => {
      const mv = moves[i];
      if (!mv) return;
      const t = Math.min(1, Math.max(0, (now - mv.from) / mv.span));
      m.position.y = mv.turn ? 0 : height(t);
      m.rotation.y = -0.25 + (mv.turn ? ease(t) * Math.PI * 2 : 0);
      if (t >= 1) {
        moves[i] = null;
        m.position.y = 0;
        m.rotation.y = -0.25;
      }
    });
    gl.render(scene, cam);
    if (moves.some(Boolean)) ask();
  };
  const ask = (): void => {
    if (up && !frame && !down) frame = requestAnimationFrame(draw);
  };
  /** The five fill the width, whatever the box's shape. */
  const resize = (): void => {
    const { clientWidth: x, clientHeight: y } = at;
    if (!x || !y) return;
    gl.setSize(x, y, false);
    cam.aspect = x / y;
    const half = Math.tan((cam.fov * Math.PI) / 360);
    const d = Math.max((GAP * TROPHIES.length) / 2 / (half * cam.aspect), 0.62 / half);
    cam.position.set(0, 0.52 + d * 0.12, d);
    cam.lookAt(0, 0.5, 0);
    cam.updateProjectionMatrix();
    ask();
  };
  const size = new ResizeObserver(resize);
  gl.domElement.addEventListener('webglcontextlost', gone);
  gl.domElement.addEventListener('click', (e) => {
    const r = gl.domElement.getBoundingClientRect();
    const i = Math.min(TROPHIES.length - 1, Math.floor(((e.clientX - r.left) / r.width) * TROPHIES.length));
    if (calm || i >= got || i < 0 || moves[i]) return;
    moves[i] = { from: performance.now(), span: TURN, turn: true };
    ask();
  });
  /** One more trophy, or after the last the shaders for them all; then the shelf is there and they drop in. */
  const make = (): void => {
    if (down) return;
    if (!at.isConnected) return stop();
    const i = all.length;
    if (i < TROPHIES.length) {
      const m = new THREE.Mesh(build(i, i < got), mat);
      m.position.x = (i - (TROPHIES.length - 1) / 2) * GAP;
      m.rotation.y = -0.25;
      scene.add(m);
      all.push(m);
      after(make); // a task of its own: the scene may be drawn in the next frame
      return;
    }
    const show = (): void => {
      if (down) return;
      if (!at.isConnected) return stop();
      up = true;
      const now = performance.now();
      if (!calm) for (let k = 0; k < got; k++) moves[k] = { from: now + k * STAGGER, span: DROP, turn: false };
      at.replaceChildren(gl.domElement);
      size.observe(at);
      drawn(); // the first of its frames is the long one: the scene leaves that to it
    };
    // drawn once where nobody sees it: the models go to the graphics card then, and not in the page's frame
    const unseen = (): void => {
      if (down) return;
      resize();
      gl.render(scene, cam);
      once(mark(ctx), show);
    };
    // the shaders are asked what is in them at the first drawing, so not before they can answer
    void gl.compileAsync(scene, cam).then(() => once(mark(ctx), unseen));
  };
  after(make);
  return stop;
}
