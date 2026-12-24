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
/** Set once a context has been refused: no point asking again this session. */
let broken = false;

function open(): boolean {
  if (gl) return true;
  if (broken) return false;
  try {
    gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    gl.setPixelRatio(1);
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
  return !!gl;
}

function close(): void {
  closing = false;
  if (!gl) return;
  gl.dispose();
  gl.forceContextLoss();
  gl = null;
  scene = null;
  cam = null;
}

/** A PNG data URL of what `make` builds, framed to fill the square; '' when it could not be drawn. */
function shot(key: string, make: () => THREE.Object3D | null): string {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let url = '';
  try {
    const ok = open();
    const sc = scene;
    const cm = cam;
    const g = gl;
    if (ok && sc && cm && g) {
      const obj = make();
      if (obj) {
        sc.add(obj);
        const box = new THREE.Box3().setFromObject(obj);
        const c = box.getCenter(new THREE.Vector3());
        // far enough back that the bounding sphere fits the 30 degree frame, from three quarters above
        const d = (box.getSize(new THREE.Vector3()).length() / 2 / Math.sin((cm.fov * Math.PI) / 360)) * 0.98;
        cm.position.set(c.x + d * 0.62, c.y + d * 0.42, c.z + d * 0.66);
        cm.lookAt(c);
        g.render(sc, cm);
        url = g.domElement.toDataURL('image/png');
        sc.remove(obj);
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

/** How many are taking pictures over several frames (./thumbsLater.ts): the renderer stays for them. */
let held = 0;
/** Keep the renderer until what this returns is called. */
export function holdThumbs(): () => void {
  held++;
  return () => {
    if (!--held) close();
  };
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
  shot(`ride:${v}:${ride}`, () => new THREE.Mesh(buildRide(v, ride).kit.build(), kitMaterial()));

/** Whether the picture of `art` (./thumbsLater.ts) is taken already. */
export function thumbReady(art: string, ride: number): boolean {
  const k = art.slice(1);
  if (art[0] === 'r') return cache.has(`ride:${drawn(Number(k)) === Number(k) ? k : 0}:${ride}`);
  return cache.has(`wep:${k}`) || (!rivals()?.gear && cache.has(`wep?:${k}`));
}

/** The stand-ins on the page become the rides they stood in for. */
function retake(): void {
  for (const el of document.querySelectorAll<HTMLImageElement>('img[data-ride]')) {
    const [v, ride] = (el.dataset.ride ?? '0:0').split(':').map(Number);
    el.src = rideShot(v, ride) || el.src;
    el.removeAttribute('data-ride');
  }
}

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

function rearm(): void {
  for (const el of document.querySelectorAll<HTMLImageElement>('img[data-arm]')) {
    el.src = weaponShot(el.dataset.arm as WeaponKind) || el.src;
    el.removeAttribute('data-arm');
  }
}

/** S14: a back item on its own; 'none' has nothing to draw. */
export const backThumb = (b: string): string =>
  b === 'none'
    ? ''
    : img(
        shot(`back:${b}`, () => makeBack(b)),
        'thumb sm',
      );
