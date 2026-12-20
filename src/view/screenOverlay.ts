// What is drawn over the whole picture (S10, doc 3.3.104): a light vignette that closes in with speed, the
// speed lines streaming out from where the road vanishes, and the red edge flash when the player is hit or
// thrown. One mesh, one draw call, drawn last with no depth test. Its vertices are written straight in clip
// space, so it needs no camera of its own and no render pass: no post-processing.
//
// Only the outer ring of the screen is covered (the middle, where the player and the road ahead are, is a
// hole in the mesh and costs no fill), and the lines fade out before they reach it: the feedback stays at the
// edges and is not pinned to the player (CLAUDE.md). §3.3.154: at speed on snow the overlay changed 21% of the
// picture hard (most of it the vignette on the bright snow, the lines streaking the sky over the road), so the
// lines start further out, are fainter and thinner, and their clear middle leans toward where the road
// vanishes; the vignette closes in less.

import * as THREE from 'three';

/** Segments round the ring. */
const RING = 32;
/** The ring's inner edge, as a fraction of the half-screen (an ellipse with the screen's own proportions). */
const HOLE = 0.6;
/** The lines' clear middle and where they are full, as fractions of the half-screen (§3.3.154: was 0.6, 1). */
const CLEAR = [0.75, 1.15];
/** How strong the lines are at their full, and the vignette at rest and at speed (§3.3.154: was 0.75, 0.26 + 0.26). */
const LINE_ALPHA = 0.6;
const VIG = [0.18, 0.1];
/** The most speed lines (the top tiers); lower tiers draw the first few of them. */
export const LINES_MAX = 36;

const VERT = /* glsl */ `
attribute vec2 aLine;
uniform vec2 uVp;
uniform vec2 uRes;
uniform float uTime;
uniform float uSpeed;
varying vec2 vNdc;
varying float vLine;
varying float vFade;
void main() {
  vec2 p = position.xy;
  vLine = aLine.x;
  vFade = 0.0;
  if (aLine.x > 0.5) {
    // a line: position.x its angle, .y how far along it (0 tail, 1 head), .z which side of it
    vec2 dir = vec2(cos(position.x), sin(position.x));
    float s = fract(aLine.y + uTime);
    float diag = length(uRes) * 0.5;
    float head = mix(0.3, 1.15, s) * diag;
    float len = (0.08 + 0.2 * uSpeed) * diag;
    float r = head - len * (1.0 - position.y);
    vec2 px = dir * r + vec2(-dir.y, dir.x) * position.z * (0.4 + 1.1 * position.y) * uRes.y / 720.0;
    p = uVp + px / (uRes * 0.5);
    vFade = position.y * smoothstep(0.0, 0.2, s) * (1.0 - smoothstep(0.75, 1.0, s));
  }
  vNdc = p;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec2 uVp;
uniform float uVig;
uniform float uLines;
uniform float uFlash;
uniform vec3 uFlashCol;
varying vec2 vNdc;
varying float vLine;
varying float vFade;
void main() {
  float d = length(vNdc);
  if (vLine > 0.5) {
    // measured from halfway to the vanishing point, so in a bend the clear middle leans with the road
    float dl = length(vNdc - uVp * 0.5);
    gl_FragColor = vec4(1.0, 1.0, 0.96, ${LINE_ALPHA.toFixed(2)} * uLines * vFade * smoothstep(${CLEAR[0].toFixed(2)}, ${CLEAR[1].toFixed(2)}, dl));
    return;
  }
  float v = uVig * smoothstep(0.62, 1.42, d);
  float f = uFlash * smoothstep(0.8, 1.35, d);
  float a = clamp(v + f, 0.0, 1.0);
  gl_FragColor = vec4(uFlashCol * (f / max(v + f, 0.0001)), a);
}`;

/** The ring, then every line, as one indexed geometry (the ring first, so the lines draw over it). */
function build(): { geo: THREE.BufferGeometry; ringIdx: number } {
  const pos: number[] = [];
  const line: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < RING; i++) {
    const a = (i / RING) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    // out to the screen's rectangle (a little past it), in along the same direction to the ellipse
    const k = 1.02 / Math.max(Math.abs(c), Math.abs(s));
    pos.push(c * HOLE, s * HOLE, 0, c * k, s * k, 0);
    line.push(0, 0, 0, 0);
    const n = (i + 1) % RING;
    idx.push(i * 2, i * 2 + 1, n * 2 + 1, i * 2, n * 2 + 1, n * 2);
  }
  const ringIdx = idx.length;
  for (let i = 0; i < LINES_MAX; i++) {
    // golden-angle spacing with a little wobble, and phases spread the same way: even, and the same every
    // race (no Math.random, so a capture of the same seed draws the same lines)
    const a = i * 2.39996 + Math.sin(i * 12.9898) * 0.08;
    const ph = (i * 0.618034) % 1;
    const b = pos.length / 3;
    for (const [along, side] of [
      [0, -1],
      [0, 1],
      [1, -1],
      [1, 1],
    ]) {
      pos.push(a, along, side);
      line.push(1, ph);
    }
    idx.push(b, b + 2, b + 3, b, b + 3, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aLine', new THREE.Float32BufferAttribute(line, 2));
  geo.setIndex(idx);
  return { geo, ringIdx };
}

export class ScreenOverlay {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private readonly ringIdx: number;
  private readonly u: {
    uVp: { value: THREE.Vector2 };
    uRes: { value: THREE.Vector2 };
    uTime: { value: number };
    uSpeed: { value: number };
    uVig: { value: number };
    uLines: { value: number };
    uFlash: { value: number };
    uFlashCol: { value: THREE.Color };
  };

  constructor() {
    const { geo, ringIdx } = build();
    this.ringIdx = ringIdx;
    this.u = {
      uVp: { value: new THREE.Vector2() },
      uRes: { value: new THREE.Vector2(1280, 720) },
      uTime: { value: 0 },
      uSpeed: { value: 0 },
      uVig: { value: 0 },
      uLines: { value: 0 },
      uFlash: { value: 0 },
      uFlashCol: { value: new THREE.Color(0.85, 0.12, 0.08) },
    };
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: this.u,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1e6;
    this.mesh.matrixAutoUpdate = false;
  }

  /**
   * One frame. `vp`: where the road vanishes, in clip space. `speed` 0..1 how fast the lines run and how hard
   * the vignette closes in; `lines` 0..1 how strongly they show (0 with reduced motion), `n` how many.
   */
  set(
    vp: THREE.Vector2,
    w: number,
    h: number,
    time: number,
    speed: number,
    lines: number,
    n: number,
    flash: number,
  ): void {
    const u = this.u;
    u.uVp.value.copy(vp);
    u.uRes.value.set(w, h);
    u.uTime.value = time;
    u.uSpeed.value = speed;
    u.uVig.value = VIG[0] + VIG[1] * speed;
    u.uLines.value = lines;
    u.uFlash.value = flash;
    this.mesh.geometry.setDrawRange(0, this.ringIdx + (lines > 0.001 ? n * 6 : 0));
  }
}
