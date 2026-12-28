// The renderer, the camera and the quality tier: everything one race's objects are drawn into.
// Split out of scene.ts, which was at the 500-line cap. Reads the World; never writes to it.

import * as THREE from 'three';
import { ENVS, type Env } from './env';
import { NOON_LIGHT } from './daytime';
import { Governor, TIERS, TOP, forcedTier, isSoftware, probeDevice, startTier, type QualityMode } from './quality';

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.3, 600);
  /** The GPU's name ('' when the browser won't say), for telemetry. */
  readonly gpu: string;
  portrait = false;
  /** Canvas size in CSS px, kept on resize (window.innerWidth per name tag forced a style recalc each time). */
  cssW = 1;
  cssH = 1;
  /** Set once RaceView.prewarm has compiled the programs. */
  warmed = false;
  /** Called when the quality tier changes, with the tier before (e.g. for telemetry). */
  onQuality?: (tier: number, prev: number) => void;
  /**
   * The sky (sky.ts, S07): its own chunk, so until it arrives (or if it never does) the background is the
   * plain fog colour it always was. Each frame it is stood round whatever the camera is doing.
   */
  sky?: { follow(cam: THREE.PerspectiveCamera, env: Env, tier: number, t: number): void };
  /** The weather (weather.ts, S07 3.3.103): in the scenery chunk too, and stood round the camera the same way. */
  weather?: { follow(cam: THREE.Camera, env: Env, tier: number, t: number): void };
  /** Scene seconds drawn so far: the race's own time, still in a hitstop and slowed in slow motion (see render). */
  private time = 0;
  private readonly hemi: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;
  /** Where this device starts (see quality.ts), and the tier `?quality=` pins, if any. */
  private readonly start: number;
  private readonly forced: number | null;
  private readonly gov: Governor;
  private mode: QualityMode = 'auto';
  private applied: number;
  private env: Env = ENVS.meadow;
  /** The last time-of-day Env set (daytime.ts): a studio that borrowed its daylight puts this back. */
  private graded: Env | null = null;
  private readonly retired: { dispose(): void }[] = [];

  /** Throws when the browser has no WebGL. */
  constructor(canvas: HTMLCanvasElement) {
    const dev = probeDevice();
    this.gpu = dev.gpu;
    // MSAA multiplies the pixels a phone fills and crawls on a CPU renderer; desktops keep it
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !dev.touch && !isSoftware(dev.gpu),
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // reading program logs blocks on each compile (~350 ms of a Mali phone's first frame); dev keeps the checks
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.start = startTier(dev);
    // the dev server shows the best picture (a hidden preview pane would talk the governor down); ?quality=auto there still lets it run
    this.forced =
      forcedTier(location.search) ?? (import.meta.env.DEV && !/[?&]quality=auto\b/.test(location.search) ? TOP : null);
    // two tiers are the same here when both caps are above the screen's own ratio (and fx and view match)
    const cap = (t: number) => Math.min(TIERS[t].dpr, window.devicePixelRatio || 1);
    this.gov = new Governor(
      this.forced ?? this.start,
      (a, b) => cap(a) === cap(b) && TIERS[a].fx === TIERS[b].fx && TIERS[a].view === TIERS[b].view,
    );
    this.applied = this.gov.tier;
    this.scene.background = new THREE.Color();
    this.scene.fog = new THREE.Fog(0xffffff, 110, 330);
    this.hemi = new THREE.HemisphereLight();
    this.sun = new THREE.DirectionalLight();
    this.scene.add(this.hemi, this.sun);
    this.setEnv(ENVS.meadow);
    this.resize();
  }

  /** The quality tier, 0 (cheapest) to 5. */
  get tier(): number {
    return this.gov.tier;
  }

  get qualityMode(): QualityMode {
    return this.mode;
  }

  /** What the tier's pixel ratio is being multiplied by right now (1 whole): the governor's fast lever. */
  /** §3.3.268: for the telemetry: the buffer's scale, and `cap` while the browser holds the game at 30 fps. */
  get look(): Record<string, number | boolean> {
    return { res: this.gov.scale, cap: this.gov.capped };
  }

  get resScale(): number {
    return this.gov.scale;
  }

  /** Share of spark and dust particles thrown at this tier. */
  get fxScale(): number {
    return TIERS[this.gov.tier].fx;
  }

  /**
   * The environment the scene is lit for, as daylight: a race at night or dusk hands back its zone's own day
   * (Env.day), so a studio built from it (the podium, the garage showcase) is lit as it always was, and
   * setting that same object again puts the race's time back (setEnv).
   */
  get envNow(): Env {
    return this.env.day ?? this.env;
  }

  /** The environment exactly as it is lit, time of day and all. */
  get lit(): Env {
    return this.env;
  }

  setEnv(e: Env): void {
    if (this.graded && e === this.graded.day) e = this.graded;
    // a race's own Env carries its time; a studio's (spread from envNow's daylight) carries none and leaves it
    if (e.time) this.graded = e.day ? e : null;
    this.env = e;
    (this.scene.background as THREE.Color).set(e.sky);
    (this.scene.fog as THREE.Fog).color.set(e.sky);
    this.applyView();
    this.hemi.color.set(e.hemiSky);
    this.hemi.groundColor.set(e.hemiGround);
    this.hemi.intensity = e.hemi;
    this.sun.color.set(e.sun);
    this.sun.intensity = e.sunI;
    const [x, y, z] = e.light ?? NOON_LIGHT;
    this.sun.position.set(x, y, z);
  }

  resize(): void {
    const w = (this.cssW = window.innerWidth);
    const h = (this.cssH = window.innerHeight);
    // the screen's own ratio can change too (the window moved to another monitor, the page was zoomed)
    const r = this.ratio();
    if (this.renderer.getPixelRatio() !== r) this.renderer.setPixelRatio(r);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = w / h < 1;
    this.camera.updateProjectionMatrix();
  }

  /** One frame of `ms`; `active` false when not racing (a menu, paused). Moves the tier and the
   *  drawing buffer's size in auto mode; `applyTier` picks up both. */
  frame(ms: number, active: boolean): void {
    if (this.mode !== 'auto' || this.forced !== null) return;
    const was = this.gov.capped;
    if (this.gov.frame(ms, active)) this.applyTier();
    if (this.gov.capped !== was) this.onCap?.(this.gov.capped, this.gov.fps);
  }

  /** §3.3.268: the browser holds the game at 30 frames a second (or no longer does). */
  onCap: ((on: boolean, fps: number) => void) | null = null;

  /** A race begins: the governor may step up once again. */
  raceStart(): void {
    this.gov.raceStart();
  }

  /** The player's setting: 'auto' lets the governor choose, 'low' and 'high' pin a tier. `?quality=` beats both. */
  setQualityMode(mode: QualityMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    if (this.forced !== null) return;
    this.gov.reset(mode === 'low' ? Math.min(1, this.start) : mode === 'high' ? TOP : this.start);
    this.applyTier();
  }

  /**
   * Draws the frame, then frees what a finished race left (see retire). `dt`: the scene time since the last
   * frame as the caller runs it (the race's is stopped in a hitstop and slowed in slow motion), which is the
   * weather's clock; screens without weather leave it out.
   */
  render(dt = 0): void {
    this.time += dt;
    this.sky?.follow(this.camera, this.env, this.gov.tier, this.time);
    this.weather?.follow(this.camera, this.env, this.gov.tier, this.time);
    this.renderer.render(this.scene, this.camera);
    if (this.retired.length) {
      for (const o of this.retired) o.dispose();
      this.retired.length = 0;
    }
  }

  /**
   * Frees a finished race's GPU objects after the next frame rather than now: disposing the last material
   * using a shader program deletes the program, and the next race would compile it all over again. Once the
   * new race has been drawn its own materials hold those programs, and freeing the old ones costs nothing.
   */
  retire(items: Iterable<{ dispose(): void }>): void {
    for (const o of items) this.retired.push(o);
  }

  private ratio(): number {
    return Math.min(TIERS[this.gov.tier].dpr, window.devicePixelRatio || 1) * this.gov.scale;
  }

  private applyTier(): void {
    const t = this.gov.tier;
    const r = this.ratio();
    if (this.renderer.getPixelRatio() !== r) this.renderer.setPixelRatio(r);
    if (t !== this.applied) {
      this.applyView();
      this.onQuality?.(t, this.applied);
    }
    this.applied = t;
  }

  /**
   * The fog at this tier's share of the environment's, and the far plane just past where it is solid: what
   * lies beyond would be drawn in the sky's own colour, so clipping it changes nothing on screen.
   */
  private applyView(): void {
    const v = TIERS[this.gov.tier].view;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = this.env.fogNear * v;
    fog.far = this.env.fogFar * v;
    this.camera.far = fog.far + 10;
    this.camera.updateProjectionMatrix();
  }
}
