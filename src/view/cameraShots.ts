// T10 (§3.3.126): the three shots the race camera cuts away to and comes back from. The race camera works out
// where the chase camera would stand and look; these move that pose, and hand it back as it was once they
// are done:
// - the opener: through the countdown, from high above the grid down to the chase camera behind the bike
//   (shorter in a new player's first race; any key or tap ends it there and then);
// - the finish: a low camera at the roadside ahead of the line that the player rides past, slowed down by
//   the event reaction (src/view/react.ts) while the camera holds on them;
// - the knock: knocked flying at speed, the camera backs off and climbs for a moment so the flight and the
//   landing are in the picture, then comes back in.
// None of them for a player who asked for less motion. View only: sim points in, world points out.

import * as THREE from 'three';
import { toWorld } from './road';
import { MOTION } from './motion';

/** Seconds the opener takes, and in a new player's first race. Both end inside the 2 s countdown. */
export const OPEN_S = 1.8;
export const OPEN_ROOKIE_S = 0.9;
/** Where the opener starts, against the point the camera follows: up, behind, out to the side, and the look-at's lead. */
const SKY = { h: 21, back: 3, side: 7, look: 11 };

/** The finish camera: out from the player, its height, and how much of the player's travel it follows. */
const FIN = { side: 5.2, h: 1.5, follow: 0.5, in: 0.3, hold: 2.3, out: 0.6 };

/** The knock: metres further back and further up at its widest, and the seconds it lasts. */
const KNOCK = { back: 4.5, up: 2.6, s: 1.3 };

const smooth = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const easeInOut = (u: number): number => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

export class CameraShots {
  private openT = -1;
  private openS = OPEN_S;
  private finT = -1;
  private finSide = 1;
  private finZ = 0;
  private finZ0 = 0;
  private knockT = -1;
  private knockK = 0;
  private readonly p = new THREE.Vector3();
  private readonly l = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private listening = false;

  /** The countdown has begun: drop in from above (`rookie`: the short one). */
  open(rookie: boolean): void {
    if (MOTION.calm) return;
    this.openS = rookie ? OPEN_ROOKIE_S : OPEN_S;
    this.openT = 0;
    this.listen(true);
  }

  /** The player crossed the line at `focusZ` going `speed` m/s; the camera waits on the `side` (+1/-1) of them. */
  finish(side: number, focusZ: number, speed: number): void {
    if (MOTION.calm) return;
    this.skip();
    this.finT = 0;
    this.finSide = side;
    this.finZ0 = focusZ;
    // far enough ahead that the player reaches it a fraction of a second in, at any speed
    this.finZ = focusZ + 1 + speed * 0.2;
  }

  /** The player was knocked flying, `power` 0..1. */
  knock(power: number): void {
    if (MOTION.calm || power <= 0 || this.finT >= 0) return;
    this.knockK = Math.max(this.knockK * this.knockLeft(), Math.min(1, power));
    this.knockT = 0;
  }

  /** Any key or tap during the opener: straight to the chase camera. */
  skip(): void {
    this.openT = -1;
    this.listen(false);
  }

  /** A new run of the race (the highlight): nothing is playing. */
  reset(): void {
    this.skip();
    this.finT = -1;
    this.knockT = -1;
    this.knockK = 0;
  }

  /** Whether a shot is moving the camera: the roll with the road's bank is left out while one is. */
  get busy(): boolean {
    return this.openT >= 0 || this.finT >= 0;
  }

  /**
   * Moves the chase pose (`pos`, `look`, world space) for the shot playing, around the sim point (fx, fz)
   * the camera follows. Returns how far the pose is from the chase camera's, 0 to 1.
   */
  apply(pos: THREE.Vector3, look: THREE.Vector3, fx: number, fz: number, dt: number): number {
    let w = 0;
    if (this.openT >= 0) {
      this.openT += dt;
      const u = this.openT / this.openS;
      if (u >= 1) this.skip();
      else {
        const k = 1 - easeInOut(u);
        toWorld(fx + SKY.side * k * 0.6, SKY.h, fz - SKY.back, this.p);
        toWorld(fx, 0, fz + SKY.look, this.l);
        pos.lerp(this.p, k);
        look.lerp(this.l, k);
        w = k;
      }
    }
    if (this.finT >= 0) {
      this.finT += dt;
      const t = this.finT;
      const k = t < FIN.in ? smooth(t / FIN.in) : t < FIN.hold ? 1 : Math.max(0, 1 - smooth((t - FIN.hold) / FIN.out));
      if (t >= FIN.hold + FIN.out) this.finT = -1;
      const z = this.finZ + (fz - this.finZ0) * FIN.follow;
      toWorld(fx + this.finSide * FIN.side, FIN.h, z, this.p);
      toWorld(fx, 0.9, fz + 0.8, this.l);
      pos.lerp(this.p, k);
      look.lerp(this.l, k);
      w = Math.max(w, k);
    }
    if (this.knockT >= 0) {
      this.knockT += dt;
      const k = this.knockK * this.knockLeft();
      if (this.knockT >= KNOCK.s) {
        this.knockT = -1;
        this.knockK = 0;
      }
      // straight back along the line of sight, and up
      this.d.subVectors(pos, look).setY(0).normalize();
      pos.addScaledVector(this.d, KNOCK.back * k);
      pos.y += KNOCK.up * k;
    }
    return w;
  }

  /** The knock's share left now: out fast, a short hold, back in slowly. */
  private knockLeft(): number {
    if (this.knockT < 0) return 0;
    const u = this.knockT / KNOCK.s;
    return u < 0.15 ? smooth(u / 0.15) : u < 0.4 ? 1 : 1 - smooth((u - 0.4) / 0.6);
  }

  private readonly onInput = (): void => this.skip();

  private listen(on: boolean): void {
    if (on === this.listening || typeof addEventListener === 'undefined') return;
    this.listening = on;
    if (on) {
      addEventListener('keydown', this.onInput);
      addEventListener('pointerdown', this.onInput);
    } else {
      removeEventListener('keydown', this.onInput);
      removeEventListener('pointerdown', this.onInput);
    }
  }
}
