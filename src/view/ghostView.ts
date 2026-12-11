// S15 (§3.3.112): the player's ghost as it is drawn: one rider, pale and see-through, with no shadow, no
// ragdoll and nothing it can touch. It is placed the way the race view places a rider (src/view/scene.ts),
// from the ghost's own world, which src/app/ghostRun.ts steps beside the real one. Down, it is the scooter
// lying where it slid; past the line it fades out.

import { RiderView } from './rider';
import { place, rampLift, RAMP_LOOK } from './road';
import type { Rider } from '../sim/types';
import type { World } from '../sim/world';
import type { RaceView } from './scene';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** How solid the ghost is drawn at most, and how fast it fades once over the line (per second). */
const GHOST = { opacity: 0.38, glow: 0.35, fade: 0.6 };

export class GhostView {
  private readonly rv: RiderView;
  private down = false;
  private fade = 1;

  constructor(
    private readonly view: RaceView,
    body: number,
    ride: number,
    vehicle: number,
  ) {
    this.rv = new RiderView(body, ride, vehicle);
    const m = this.rv.mat;
    m.opacity = GHOST.opacity;
    m.depthWrite = false; // behind it the road and the riders still show, and it never hides the player
    m.emissiveIntensity = GHOST.glow; // pale: a white wash over its own colours
    this.rv.root.traverse((o) => (o.castShadow = false));
    view.group.add(this.rv.root);
  }

  /** Where the ghost's rider is between its last two ticks. */
  update(w: World, dt: number, alpha: number): void {
    const r = w.player;
    const root = this.rv.root;
    if (r.finished) this.fade = Math.max(0, this.fade - dt * GHOST.fade);
    const show = this.fade > 0 && r.state !== 'away' && this.view.cine === 0;
    root.visible = root.matrixWorldAutoUpdate = show;
    if (!show) return;
    const down = r.state === 'down';
    if (down !== this.down) this.rv.setDown((this.down = down), r.slide < 0 ? -1 : 1);
    const x = down ? lerp(r.bikePX, r.bikeX, alpha) : lerp(r.px, r.x, alpha);
    const z = down ? lerp(r.bikePZ, r.bikeZ, alpha) : lerp(r.pz, r.z, alpha);
    place(root, x, down ? 0 : lift(w, r, x, z, alpha), z, this.rv.yaw);
    this.rv.mat.opacity = GHOST.opacity * this.fade;
    this.rv.update(dt, r.speed, 0);
  }

  /** Gone with the race: it is left in the race view's group, whose own dispose frees it with the rest. */
  dispose(): void {
    this.rv.root.visible = false;
  }
}

/** How high the ghost is drawn: up a ramp, or along a jump's arc (the race view's `lift`, for one rider). */
function lift(w: World, r: Rider, x: number, z: number, alpha: number): number {
  if (r.airT > 0 && r.airMax > 0) {
    const k = Math.min(1, Math.max(0, 1 - (r.airT - alpha) / r.airMax));
    let best: { trail: boolean; z: number } | null = null;
    for (const m of w.road.ramps) if (m.z <= r.z && (!best || m.z > best.z)) best = m;
    const lip = best ? (best.trail ? RAMP_LOOK.trailH : RAMP_LOOK.roadH) : 0;
    return lip * (1 - k) + Math.min(2.4, 0.075 * r.airMax) * 4 * k * (1 - k);
  }
  return rampLift(w.road.ramps, x, z);
}
