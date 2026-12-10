// The show purse's fireworks rental (S13): a few seconds of bursts over the results card after a race the
// player booked them for. A canvas of its own over the app, untouchable, gone when the last spark is.
// Its own chunk: the results screen fetches it only on a race that had them booked.

import { MOTION } from './motion';

const COLOURS = ['#ffd23f', '#ff4fd8', '#3cd6ff', '#9cff3c', '#ff7a1a', '#ffffff'];
/** How long the show lasts, in ms; the last burst goes up a second before the end. */
const SHOW_MS = 3200;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  c: string;
}

/** A tiny seeded generator: the view may use Math.random, but a seed keeps the show the same in screenshots. */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function fireworks(host: HTMLElement, seed = 7): void {
  const cv = document.createElement('canvas');
  cv.className = 'fireworks';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:20';
  host.appendChild(cv);
  const ctx = cv.getContext('2d');
  if (!ctx) return cv.remove();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = (cv.width = Math.round(host.clientWidth * dpr));
  const h = (cv.height = Math.round(host.clientHeight * dpr));
  const r = rng(seed);
  const sparks: Spark[] = [];
  // calm motion: fewer, slower bursts, and none in the middle of the screen
  const bursts = MOTION.calm ? 3 : 7;
  const at = Array.from({ length: bursts }, (_, i) => (i * (SHOW_MS - 1000)) / bursts);
  let fired = 0;
  const t0 = performance.now();
  let last = t0;
  const burst = () => {
    const side = fired % 2 ? 0.75 : 0.25;
    const x = w * (side + (r() - 0.5) * 0.3);
    const y = h * (0.15 + r() * 0.25);
    const c = COLOURS[Math.floor(r() * COLOURS.length)];
    const n = MOTION.calm ? 28 : 48;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = (0.12 + r() * 0.1) * dpr;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: r() < 0.2 ? '#ffffff' : c });
    }
    fired++;
  };
  const frame = (now: number) => {
    const ms = now - t0;
    const dt = Math.min(50, now - last);
    last = now;
    while (fired < bursts && ms >= at[fired]) burst();
    ctx.clearRect(0, 0, w, h);
    for (const s of sparks) {
      s.vy += 0.00035 * dpr * dt;
      s.vx *= 0.985;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt / 1100;
      if (s.life <= 0) continue;
      ctx.globalAlpha = s.life;
      ctx.fillStyle = s.c;
      ctx.fillRect(s.x - 2 * dpr, s.y - 2 * dpr, 4 * dpr, 4 * dpr);
    }
    if (ms < SHOW_MS || sparks.some((s) => s.life > 0)) requestAnimationFrame(frame);
    else cv.remove();
  };
  requestAnimationFrame(frame);
}
