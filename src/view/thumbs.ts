// Pictures of the things the garage sells, drawn from the geometry the race itself uses. 3.3.66: the Rides
// tab listed six vehicles as three lines of text each, so "Shopping cart" and "Office chair" read as the
// same purchase; the Looks tab gave paint a swatch but left hats and weapons as bare names.
//
// A throwaway 128 px renderer draws each one once, to a data URL kept for the session. It is opened on the
// first picture of a batch and closed on the microtask after it, so the garage never holds a second WebGL
// context while the race is running. Everything is wrapped: a refused context (an old phone, a lost one
// after a long session) just gives back '' and the caller falls back to the plain card it had before.

import * as THREE from 'three';
import { buildRide } from './rides';
import { drawn, whenRides } from './ridePack';
import { makeHat } from './hats';
import { makeBack } from './wardrobeModels';
import { readLater, whenFree } from './gpuFree';
import { after } from './inTurn';
import { rivals } from './rivalsLoad';
import { makeWeapon } from './rider';
import { kitMaterial } from './toon';
import type { Hat } from '../shop';
import type { WeaponKind } from '../sim/config';

const SIZE = 128;
const cache = new Map<string, string>();

let gl: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let cam: THREE.PerspectiveCamera | null = null;
let closing = false;
/** A canvas and its context, before there is a renderer on them (`warmThumbs`). */
let bare: { canvas: HTMLCanvasElement; context: WebGL2RenderingContext } | null = null;
/** Set once a context has been refused: no point asking again this session. */
let broken = false;

const ASKED = { alpha: true, antialias: true, preserveDrawingBuffer: true };
function context(): NonNullable<typeof bare> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE; // from the start: to size it later is one more wait for the graphics card
  const got = canvas.getContext('webgl2', ASKED) as WebGL2RenderingContext | null;
  if (!got) throw new Error('no context');
  return { canvas, context: got };
}

function open(): boolean {
  if (gl) return true;
  if (broken) return false;
  try {
    bare ??= context();
    gl = new THREE.WebGLRenderer({ ...ASKED, ...bare });
    gl.setPixelRatio(1);
    // the first drawing asks for this one, and to be told is to wait for the graphics card as well
    bare.context.getExtension('EXT_texture_filter_anisotropic');
    gl.debug.checkShaderErrors = import.meta.env.DEV; // to ask for them is to wait for the graphics card
    gl.setSize(SIZE, SIZE, false);
    scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 5, 4);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9080, 2.4), sun);
    cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  } catch {
    gl = null;
    broken = true;
  }
  bare = null;
  return !!gl;
}

function close(): void {
  closing = false;
  bare?.context.getExtension('WEBGL_lose_context')?.loseContext();
  bare = null;
  ahead = '';
  read = null;
  built = null;
  if (!gl) return;
  gl.dispose();
  gl.forceContextLoss();
  gl = null;
  scene = null;
  cam = null;
}

/** A model, or the second half of building it where that takes long. */
type Model = THREE.Object3D | (() => THREE.Object3D) | null;

/** A PNG data URL of what `make` builds, framed to fill the square; '' when it could not be drawn. */
function shot(key: string, make: () => Model): string {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let url = '';
  if (ahead === key && gl && !half) {
    // it is on the canvas already
    ahead = '';
    url = read?.url() ?? '';
    read = null;
    cache.set(key, url);
    return url;
  }
  try {
    const ok = open();
    const sc = scene;
    const cm = cam;
    const g = gl;
    if (ok && sc && cm && g) {
      const from = performance.now();
      const late = (): boolean => half && performance.now() - from > BUILDS;
      let obj = built?.key === key ? built.obj : make();
      built = null;
      if (typeof obj === 'function' && !late()) obj = obj();
      if (typeof obj === 'function' || (obj && late())) {
        built = { key, obj }; // what is left of building it is a task of its own, and to draw it another
        return '';
      }
      if (obj) {
        sc.add(obj);
        const box = new THREE.Box3().setFromObject(obj);
        const c = box.getCenter(new THREE.Vector3());
        // far enough back that the bounding sphere fits the 30 degree frame, from three quarters above
        const d = (box.getSize(new THREE.Vector3()).length() / 2 / Math.sin((cm.fov * Math.PI) / 360)) * 0.98;
        cm.position.set(c.x + d * 0.62, c.y + d * 0.42, c.z + d * 0.66);
        cm.lookAt(c);
        g.render(sc, cm);
        sc.remove(obj);
        if (half) {
          ahead = key;
          read = readLater(g.getContext() as WebGL2RenderingContext, SIZE);
          return '';
        }
        url = g.domElement.toDataURL('image/png');
      }
    }
  } catch {
    url = '';
  }
  cache.set(key, url);
  // the tab draws its whole list in one go: close once that run of calls is over, not between them
  if (gl && !closing && !held) {
    closing = true;
    queueMicrotask(close);
  }
  return url;
}

/** X06: a picture in two halves: `f` asks for one, and it is only drawn; the next to ask for it takes it off the canvas.
 *  False: its model took so long to build that it is not drawn yet, and `f` is to be asked again. */
let half = false;
let ahead = '';
let built: { key: string; obj: Model } | null = null;
/** How long building a model may take, for drawing it in the same task, ms. */
const BUILDS = 6;
export function drawAhead(f: () => void): boolean {
  half = !!held;
  try {
    f();
  } finally {
    half = false;
  }
  return !built;
}

/** To read a picture the graphics card is not done with holds the page until it is, half a second at the worst (X06):
 *  the one that was drawn ahead is on its way over by itself, and this is whether it has come. */
let read: ReturnType<typeof readLater> | null = null;
export const aheadDone = (): boolean => !ahead || !gl || !read || read.reached();

/** How many are taking pictures over several frames (./thumbsLater.ts): the renderer stays for them. */
let held = 0;
/** Keep the renderer until what this returns is called. */
export function holdThumbs(): () => void {
  held++;
  return () => {
    if (!--held) whenFree(() => held || close());
  };
}

/** A task of its own for what comes next, once a frame has been. */
const pause = (): Promise<void> => new Promise((r) => after(() => whenFree(r)));

/** X06: the context, the renderer on it and its shaders, one after another and ready before the first picture: that one
 *  paid for them all at once. For whoever holds the renderer (`holdThumbs`). */
export async function warmThumbs(): Promise<void> {
  if (!gl && !broken && !bare) {
    await pause();
    if (!held || gl || bare) return;
    try {
      bare = context();
    } catch {
      broken = true;
      return;
    }
    await pause();
  }
  if (!held || !open()) return;
  await pause();
  if (!gl || !scene || !cam) return;
  const one = new THREE.BoxGeometry();
  one.setAttribute('color', one.getAttribute('normal'));
  const box = new THREE.Mesh(one, kitMaterial());
  await gl.compileAsync(box, cam, scene).catch(() => {});
  await pause();
  if (!gl || !scene || !cam) return;
  // the first drawing with them asks the graphics card what is in them
  scene.add(box);
  gl.render(scene, cam);
  scene.remove(box);
  await pause();
}

/** `<img>` markup for a thumbnail, or '' where there is nothing to show. */
const img = (url: string, cls: string): string =>
  url ? `<img class="${cls}" src="${url}" alt="" loading="lazy">` : '';

/** The vehicle as it is ridden (the player's current ride number picks the wheels and the frame). */
export function rideThumb(v: number, ride: number): string {
  if (drawn(v) === v) return img(rideShot(v, ride), 'thumb');
  // G17: its model is on the way; the scooter stands in until the pictures are taken again
  whenRides(retake);
  return img(rideShot(0, ride), `thumb" data-ride="${v}:${ride}`);
}
const rideShot = (v: number, ride: number): string =>
  shot(`ride:${v}:${ride}`, () => {
    const { kit } = buildRide(v, ride);
    return () => new THREE.Mesh(kit.build(), kitMaterial());
  });

/** Whether the picture of `art` (./thumbsLater.ts) is taken already. */
export function thumbReady(art: string, ride: number): boolean {
  const k = art.slice(1);
  if (art[0] === 'r') return cache.has(`ride:${drawn(Number(k)) === Number(k) ? k : 0}:${ride}`);
  if (art[0] === 'h') return cache.has(`hat:${k}`);
  if (art[0] === 'b') return cache.has(`back:${k}`);
  return cache.has(`wep:${k}`) || (!rivals()?.gear && cache.has(`wep?:${k}`));
}

/** The pictures `sel` finds are taken again, each as `f` says, one to a frame: together they were the longest task on the page (X06). */
function again(sel: string, f: (el: HTMLImageElement) => string): void {
  const left = [...document.querySelectorAll<HTMLImageElement>(sel)];
  if (!left.length) return;
  const release = holdThumbs();
  const next = (): void => {
    let el = left.shift();
    while (el && !el.isConnected) el = left.shift();
    if (!el) return release();
    const it = el;
    const take = (): void => {
      if (!aheadDone()) return void setTimeout(take, 4);
      it.src = f(it) || it.src;
      it.removeAttribute('data-ride');
      it.removeAttribute('data-arm');
      after(next);
    };
    const draw = (): void => void setTimeout(drawAhead(() => void f(it)) ? take : draw);
    draw();
  };
  void warmThumbs().then(next);
}

/** The stand-ins on the page become the rides they stood in for. */
const retake = (): void =>
  again('img[data-ride]', (el) => {
    const [v, ride] = (el.dataset.ride ?? '0:0').split(':').map(Number);
    return rideShot(v, ride);
  });

/** A hat on its own; 'none' has nothing to draw. */
export const hatThumb = (h: Hat): string =>
  h === 'none'
    ? ''
    : img(
        shot(`hat:${h}`, () => makeHat(h)),
        'thumb sm',
      );

/** A weapon on its own. G17: a bat stands in for one whose model is on the way, until the pictures are taken again. */
export function weaponThumb(k: WeaponKind): string {
  const gear = rivals()?.gear;
  if (!gear || gear.has(k)) return img(weaponShot(k, gear ? 'wep' : 'wep?'), 'thumb sm');
  gear.whenArms(rearm);
  return img(weaponShot('bat'), `thumb sm" data-arm="${k}`);
}
const weaponShot = (k: WeaponKind, key = 'wep'): string => shot(`${key}:${k}`, () => makeWeapon(k));

const rearm = (): void => again('img[data-arm]', (el) => weaponShot(el.dataset.arm as WeaponKind));

/** S14: a back item on its own; 'none' has nothing to draw. */
export const backThumb = (b: string): string =>
  b === 'none'
    ? ''
    : img(
        shot(`back:${b}`, () => makeBack(b)),
        'thumb sm',
      );
