// S09: the podium before the results of a cup race the player finished in the top three. The race's road
// is put away for a moment and the first three stand on their blocks; the winner hops and punches the air
// under confetti, and a player on the second or third block thumps away at it in a sulk. 1.6 s, and any tap
// or key skips it (as the highlight is skipped). A chunk of its own, fetched while the race is on.
// T10 (§3.3.126): the other two act as well -- second place swipes jealously towards the winner, third is
// just happy to be there -- and a player who missed the podium gets a beat of their own in front of it
// (podiumMiss.ts), under a second.

import * as THREE from 'three';
import type { World } from '../sim/world';
import { HATS, BACKS } from '../shop';
import type { Save } from '../meta';
import type { RaceView } from './scene';
import type { Stage } from './stage';
import type { Env } from './env';
import type { Hud } from './hud';
import { RiderView, rbox } from './rider';
import { makeHat } from './hats';
import { wearBack } from './wardrobeModels';
import { Kit, cached, kitMaterial, isShared } from './toon';
import { sfx } from './audio';
import { tl } from '../i18n/late';
import { PodiumMiss, MISS_S } from './podiumMiss';

/** How long it stands before the results come up. */
export const PODIUM_S = 1.6;
/** The blocks, by place: where each stands and how tall it is. */
const BLOCKS = [
  { x: 0, h: 0.95, col: 0xf2c230 },
  { x: -1.75, h: 0.65, col: 0xc9ccd2 },
  { x: 1.75, h: 0.42, col: 0xc98a4a },
] as const;
const CONFETTI = 70;
const CONF_COLS = [0xf2c230, 0xe8463c, 0x3c7be8, 0x4cb85c, 0xf0f0ea, 0x8a5ad8];

const blocksGeo = () =>
  cached('podium-blocks', () => {
    const k = new Kit(0.04).add(new THREE.CylinderGeometry(4.6, 4.6, 0.04, 48), 0x5c616c, {
      at: [0, -0.02, 0],
      ink: false,
    });
    for (const [i, b] of BLOCKS.entries()) {
      k.add(rbox(1.6, b.h, 1.5, 0.06), b.col, { at: [b.x, b.h / 2, 0] });
      // the place on its face, as pips: one, two, three
      for (let n = 0; n <= i; n++)
        k.add(rbox(0.16, 0.16, 0.04, 0.04), 0x1b1b22, { at: [b.x + (n - i / 2) * 0.26, b.h * 0.5, 0.76], ink: false });
    }
    return k.build();
  });

export class Podium {
  private readonly group = new THREE.Group();
  private readonly riders: { v: RiderView; place: number; me: boolean; y: number }[] = [];
  /** The player off the podium (T10), and how long this runs. */
  private miss: PodiumMiss | null = null;
  private len = PODIUM_S;
  private readonly env0: Env;
  private readonly fov0: number;
  private readonly tag: HTMLElement;
  private readonly conf: THREE.InstancedMesh;
  private readonly bits: { x: number; y: number; z: number; vy: number; r: number; vr: number }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly s = new THREE.Vector3(1, 1, 1);
  private readonly p = new THREE.Vector3();
  private t = 0;
  private beat = 0;
  private over = false;

  private readonly skip = (e: Event) => {
    // Ctrl+R, devtools, a screen reader's commands: not a skip, and not the podium's to swallow
    if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.altKey)) return;
    e.preventDefault();
    e.stopPropagation();
    this.end();
  };

  /** `save`: whose hat and back the player wears; `done` is called once, when it ends or is skipped. */
  constructor(
    private readonly stage: Stage,
    private readonly view: RaceView,
    w: World,
    save: Save,
    private readonly hud: Hud,
    private readonly done: () => void,
  ) {
    this.env0 = stage.envNow;
    this.fov0 = stage.camera.fov;
    // indoors: no snow or gulls (weather.ts)
    stage.setEnv({ ...this.env0, sky: 0x2c303b, fogNear: 40, fogFar: 90, weather: null });
    view.group.visible = false;
    this.group.add(new THREE.Mesh(blocksGeo(), kitMaterial()));
    w.riders.forEach((r, i) => {
      if (r.thug || r.place < 1 || (r.place > 3 && i !== 0)) return;
      const src = view.riders[i];
      const v = new RiderView(src.body, src.ride, src.vehicle, src.mark);
      v.dress(makeHat(r.boss ? 'crown' : i === 0 ? HATS[save.hat.cur] : 'none'));
      if (i === 0) wearBack(v, BACKS[save.back.cur]);
      if (r.place > 3) {
        this.miss = new PodiumMiss(v);
        this.len = MISS_S;
        this.group.add(this.miss.group);
        return;
      }
      // third place is just glad to be up there
      if (i !== 0 && r.place === 3) v.cheer = true;
      const b = BLOCKS[r.place - 1];
      v.root.position.set(b.x, b.h, 0);
      // the two either side turn in a little towards the winner
      v.root.rotation.y = b.x === 0 ? 0 : -Math.sign(b.x) * 0.35;
      if (r.boss) v.root.scale.setScalar(1.15);
      this.riders.push({ v, place: r.place, me: i === 0, y: b.h });
      this.group.add(v.root);
    });
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    // T09 (3.3.128): more of it on the tiers that throw more sparks (quality.ts fx over 1)
    const pieces = Math.round(CONFETTI * Math.max(1, stage.fxScale));
    this.conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.1, 0.16), mat, pieces);
    const c = new THREE.Color();
    for (let i = 0; i < pieces; i++) {
      this.bits.push({
        x: (Math.random() - 0.5) * 6,
        y: 3.2 + Math.random() * 3,
        z: (Math.random() - 0.5) * 2.4,
        vy: 1.2 + Math.random() * 1.2,
        r: Math.random() * 6,
        vr: 3 + Math.random() * 6,
      });
      this.conf.setColorAt(i, c.set(CONF_COLS[i % CONF_COLS.length]));
    }
    this.conf.frustumCulled = false;
    this.group.add(this.conf);
    stage.scene.add(this.group);
    const won = this.riders.some((r) => r.me && r.place === 1);
    if (won) sfx.fanfare();
    this.tag = document.createElement('div');
    this.tag.className = 'replaytag on podtag';
    this.tag.innerHTML = `<small>${tl('tapSkip')}</small>`;
    hud.root.classList.add('cine');
    hud.root.appendChild(this.tag);
    // not on the tap that ended the race (or skipped the highlight)
    setTimeout(() => {
      if (this.over) return;
      addEventListener('pointerdown', this.skip, true);
      addEventListener('keydown', this.skip, true);
    }, 250);
  }

  frame(dt: number): void {
    if (this.over) return;
    this.t += dt;
    const beat = Math.floor(this.t / 0.42);
    const newBeat = beat !== this.beat;
    this.beat = beat;
    for (const r of this.riders) {
      if (r.place === 1) {
        // the winner: hops, a fist in the air on every beat
        r.v.root.position.y = r.y + Math.abs(Math.sin(this.t * 7.5)) * 0.32;
        if (newBeat) r.v.swing(beat % 2 ? 1 : -1);
      } else if (r.me && newBeat) {
        // a sulk: thumping the block, squashed by each blow
        r.v.hit(beat % 2 ? 1 : -1);
        if (beat < 4) sfx.thunk(false);
      } else if (!r.me && r.place === 2 && newBeat && beat % 2 === 1) {
        // second place: a jealous swipe towards the winner on every other beat (it never reaches)
        r.v.swing(-1);
      }
      r.v.update(dt, 0, 0);
    }
    this.miss?.frame(this.t, dt);
    for (const [i, b] of this.bits.entries()) {
      b.y -= b.vy * dt;
      b.r += b.vr * dt;
      this.p.set(b.x + Math.sin(b.r * 0.7) * 0.15, b.y, b.z);
      this.q.setFromEuler(this.e.set(b.r, b.r * 0.6, 0));
      this.conf.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    }
    this.conf.instanceMatrix.needsUpdate = true;
    this.frameCamera();
    this.stage.render();
    if (this.t >= this.len) this.end();
  }

  /** In front of the blocks, a little above, all three in frame and the camera easing in. */
  private frameCamera(): void {
    const cam = this.stage.camera;
    const fov = 40;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    const half = Math.tan(((fov / 2) * Math.PI) / 180);
    // the blocks' feet to the winner's raised fist (about 3.8 m up) high, the three blocks wide
    // a miss (T10) also needs the floor in front, where the player's dummy lies: a little further back and lower
    const low = this.miss ? 0.4 : 0;
    const d =
      Math.max(2.15 / half, 3.1 / (half * cam.aspect)) *
      (1.08 - 0.06 * Math.min(1, this.t / this.len)) *
      (this.miss ? 1.12 : 1);
    cam.position.set(0, 1.8 - low + d * 0.12, d);
    cam.lookAt(0, 1.75 - low, 0);
  }

  /** Gives the scene back to the race (the results go over it). */
  end(): void {
    if (this.over) return;
    this.over = true;
    removeEventListener('pointerdown', this.skip, true);
    removeEventListener('keydown', this.skip, true);
    this.tag.remove();
    this.hud.root.classList.remove('cine');
    const bin = new Set<{ dispose(): void }>([this.conf, this.conf.geometry, this.conf.material as THREE.Material]);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (!isShared(m.geometry)) bin.add(m.geometry);
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (!isShared(mt)) bin.add(mt);
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) bin.add((o as THREE.SkinnedMesh).skeleton);
    });
    this.group.removeFromParent();
    this.stage.retire(bin);
    this.view.group.visible = true;
    this.stage.setEnv(this.env0);
    const cam = this.stage.camera;
    cam.fov = this.fov0;
    cam.updateProjectionMatrix();
    this.done();
  }
}
