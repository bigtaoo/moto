// DOM overlay. Per-frame changes go through transform/opacity only; text is touched only when it changes.

import { icon } from './icons';
import { controlKind } from './input';
import { DESKTOP } from '../device';
import type { World } from '../sim/world';
import { armReach } from '../sim/armKnacks';
import { ATTACK } from '../sim/config';
import type { RaceView } from './scene';
import { BREAK_AT, type Nemesis } from '../feud';
import { Results } from './results';
import { MenuSlot } from './menuSlot';
import type { Garage } from './garageScreen';
import { Tags } from './hudtags';
import { HudHint, type Hint } from './hudHint';
import { t, money } from '../i18n';
import { LazySlot } from '../lazySlot';
import { withLate } from '../i18n/late';
import { handleOf, me, mine, nameOf } from './me';
import '../style.coach.css';

const $ = <T extends HTMLElement = HTMLElement>(root: ParentNode, sel: string) => root.querySelector(sel) as T;

/** Set a class only when it would change: a no-op `toggle` still dirties the element's style. */
const cls = (el: HTMLElement, name: string, on: boolean) => {
  if (el.classList.contains(name) !== on) el.classList.toggle(name, on);
};

/** Call-outs standing in the bottom lane at once. Three fit where the stack used to hang -- over the
 *  player -- but the lane between their feet and the hint pill is two rows tall on a phone held
 *  sideways, and the oldest row of three landed back on the dummy's wheels. The newest line is the one
 *  being read; a third pushes the oldest out a little sooner instead of climbing. (3.3.81) */
const POP_MAX = 2;
/** Seconds a call-out is up: its `popup` animation (style.css). */
const POP_LIFE = 1.1;

export class Hud {
  readonly root: HTMLElement;
  private readonly placeEl: HTMLElement;
  private readonly hpEl: HTMLElement;
  private readonly cashEl: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly dots: HTMLElement[] = [];
  /** Each dot's last offset along the bar, in whole pixels: the transform is written only when it moves. */
  private dotPx: number[] = [];
  /** The rival name tags, in src/view/hudtags.ts: their own lane of the HUD, their own placement pass. */
  readonly tags: Tags;
  /** The HUD's width: a tag is kept inside it, so a name never hangs off the screen. */
  private roomW = 0;
  private readonly popBox: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly chaser: HTMLElement;
  /** The controls line and the big teaching card (src/view/hudHint.ts). */
  private readonly hint: HudHint;
  private readonly slapL: HTMLElement;
  private readonly slapR: HTMLElement;
  private readonly incL: HTMLElement;
  private readonly incR: HTMLElement;
  private readonly heatEl: HTMLElement;
  private readonly leagueEl: HTMLElement;
  private readonly nemEl: HTMLElement;
  private readonly speedEl: HTMLElement;
  private readonly unitEl: HTMLElement;
  /** Seconds until the speedometer is next written: a few times a second, so the number can be read. */
  private speedT = 0;
  /** The taunt, up for a moment after the player puts someone down. */
  readonly tauntBtn: HTMLButtonElement;
  private tauntOn = false;
  /** The brake, for the players who have no key to hold (3.3.66). */
  readonly brakeBtn: HTMLButtonElement;
  private brakeOn = false;
  /** Per rider: seconds left of a swing wound up at the player. */
  private tellT: number[] = [];
  readonly results: Results;
  /** The pause menu and the settings card, in a chunk of their own since T02 (src/view/menuSlot.ts). */
  readonly menu: MenuSlot;
  /** Upgrades, rides and looks: reached from the title card and from the results, in a chunk of its own (S03). */
  private readonly garageSlot: LazySlot<Garage>;
  readonly pauseBtn: HTMLButtonElement;
  /** The player's sound switch, on every screen. */
  readonly muteBtn: HTMLButtonElement;
  private soundOff = false;
  private barW = 200;
  private last = {
    place: '',
    hp: '',
    cash: -1,
    fill: -1,
    slapL: false,
    slapR: false,
    chaser: -1,
    incL: false,
    incR: false,
    heat: -1,
  };
  private bannerT = 0;
  /** Seconds until the last call-out is gone, and its lane is free for the tags again. */
  private popT = 0;

  constructor(host: HTMLElement) {
    host.insertAdjacentHTML(
      'beforeend',
      `
      <div id="hud">
        <div class="top">
          <div class="place"><b>8</b><span>/8</span></div>
          <div class="hp"></div>
          <div class="league"></div>
          <div class="grow"></div>
          <div class="cash">$0</div>
          <button class="pausebtn" aria-label="${t('pause')}">${icon('pause')}</button>
        </div>
        <div class="prog"><div class="fill"></div></div>
        <div class="heat"></div>
        <div class="labels"></div>
        <div class="slap l"></div>
        <div class="slap r"></div>
        <div class="inc l">${icon('warn')}</div>
        <div class="inc r">${icon('warn')}</div>
        <div class="banner"></div>
        <div class="chaser"></div>
        <div class="hint"></div>
        <!-- after the chip and the pill on purpose: the call-outs share the bottom lane with them and,
             for the one second they are up, a call-out paints over them rather than behind (3.3.81) -->
        <div class="pops"></div>
        <div class="coach"></div>
        <div class="nemcard"></div>
        <div class="speedo"><b>0</b><span></span></div>
        <button class="taunt"></button>
        <button class="brakebtn"></button>
      </div>
      <div id="results" class="overlay hidden"><div class="card"></div></div>
      <div id="garage" class="overlay hidden"><div class="card"></div></div>
      <div id="paused" class="overlay hidden"><div class="card small"></div></div>
    `,
    );
    this.root = $(host, '#hud');
    this.placeEl = $(this.root, '.place');
    this.hpEl = $(this.root, '.hp');
    this.cashEl = $(this.root, '.cash');
    this.bar = $(this.root, '.prog');
    this.fill = $(this.root, '.prog .fill');
    this.banner = $(this.root, '.banner');
    this.popBox = $(this.root, '.pops');
    this.tags = new Tags($(this.root, '.labels'));
    this.chaser = $(this.root, '.chaser');
    this.hint = new HudHint(this.root, $(this.root, '.hint'), $(this.root, '.coach'));
    this.slapL = $(this.root, '.slap.l');
    this.slapR = $(this.root, '.slap.r');
    this.incL = $(this.root, '.inc.l');
    this.incR = $(this.root, '.inc.r');
    this.heatEl = $(this.root, '.heat');
    this.leagueEl = $(this.root, '.league');
    this.nemEl = $(this.root, '.nemcard');
    this.speedEl = $(this.root, '.speedo b');
    this.unitEl = $(this.root, '.speedo span');
    this.tauntBtn = $(this.root, '.taunt');
    this.brakeBtn = $(this.root, '.brakebtn');
    this.results = new Results($(host, '#results'));
    this.menu = new MenuSlot($(host, '#paused'));
    const garageEl = $(host, '#garage');
    this.garageSlot = new LazySlot('garage', () =>
      withLate(() => import('./garageScreen'))().then(({ Garage }) => new Garage(garageEl)),
    );
    this.pauseBtn = $(this.root, '.pausebtn');
    this.muteBtn = host.appendChild(document.createElement('button'));
    this.muteBtn.className = 'mutebtn';
    this.localize();
    this.resize();
  }

  /** The fixed text, in the current language (again once the platform has said which). */
  localize(): void {
    this.slapL.innerHTML = `${icon('left')} ${t('slap')}`;
    this.slapR.innerHTML = `${t('slap')} ${icon('right')}`;
    this.hint.localize();
    this.pauseBtn.setAttribute('aria-label', t('pause'));
    this.unitEl.textContent = t('kmh');
    this.tauntBtn.textContent = DESKTOP ? `${t('taunt')} [T]` : t('taunt');
    this.brakeBtn.textContent = t('brake');
    this.setSound(!this.soundOff);
    this.menu.localize();
    this.garage?.redraw();
  }

  /** The garage screen, once its chunk is in. */
  get garage(): Garage | null {
    return this.garageSlot.value;
  }

  /** The garage screen, loaded once: a race start asks for it early (quietly) so the results never wait on
   *  it. Null when its chunk would not come (src/lazy.ts has said so); the next ask tries again. */
  loadGarage(loud = true): Promise<Garage | null> {
    return this.garageSlot.get(loud);
  }

  /** Show the sound switch as on or off. */
  setSound(on: boolean): void {
    this.soundOff = !on;
    this.muteBtn.innerHTML = icon(on ? 'soundOn' : 'soundOff');
    this.muteBtn.setAttribute('aria-label', t(on ? 'soundOn' : 'soundOff'));
    this.muteBtn.setAttribute('aria-pressed', String(!on));
  }

  resize(): void {
    this.barW = this.bar.clientWidth || 200;
    this.roomW = this.root.clientWidth || this.barW;
    this.dotPx.fill(-1);
    this.tags.resize(this.roomW);
  }

  /** Build the per-race bits: progress dots and rival name tags. */
  setup(w: World): void {
    for (const d of this.dots) d.remove();
    this.dots.length = 0;
    for (const r of w.riders) {
      const d = document.createElement('div');
      const mine = r.id === me();
      d.className = mine ? 'dot me' : handleOf(r.id) !== undefined ? 'dot human' : r.thug ? 'dot hidden' : 'dot';
      this.bar.appendChild(d);
      this.dots.push(d);
    }
    this.tags.setup(w);
    this.last = {
      place: '',
      hp: '',
      cash: -1,
      fill: -1,
      slapL: false,
      slapR: false,
      chaser: -1,
      incL: false,
      incR: false,
      heat: -1,
    };
    this.speedT = 0;
    this.tellT = w.riders.map(() => 0);
    this.popT = 0;
    this.tags.pops.on = false;
    this.dotPx = w.riders.map(() => -1);
    this.chaser.classList.remove('on');
    this.banner.className = 'banner';
    this.root.classList.remove('flashing');
    this.resize();
  }

  /** The division and cup race, shown over the countdown. */
  /** `extra`: a second line under it (this race's mutator or boss). */
  setLeague(text: string, extra = ''): void {
    this.leagueEl.textContent = text;
    if (extra) {
      const s = document.createElement('small');
      s.textContent = extra;
      this.leagueEl.appendChild(s);
    }
    this.leagueEl.className = 'league';
    void this.leagueEl.offsetWidth;
    this.leagueEl.className = 'league show';
  }

  /** The nemesis card over the countdown: who, their record against the player, the bounty. */
  setNemesis(n: Nemesis | null, name: string, bounty: number): void {
    this.nemEl.className = 'nemcard';
    if (!n) return;
    this.nemEl.innerHTML = `<b>${icon('skull')} ${t('nemTitle', { name })}</b><span>${t('nemRecord', { hurt: n.hurt, paid: n.paid, max: BREAK_AT })}</span><span>${t('nemBounty', { n: bounty })}</span>`;
    void this.nemEl.offsetWidth;
    this.nemEl.className = 'nemcard show';
  }

  /** The controls line (src/view/hudHint.ts). */
  showHint(need: Hint | 'off'): void {
    this.hint.show(need);
  }

  /** The big teaching card over a held or slowed race (src/view/hudHint.ts). */
  coach(on: boolean, kind: 'slap' | 'steer' = 'slap'): void {
    this.hint.coach(on, kind);
  }

  flash(text: string, kind = ''): void {
    this.banner.textContent = text;
    this.banner.className = 'banner';
    void this.banner.offsetWidth; // restart the animation
    this.banner.className = `banner show ${kind}`;
    this.bannerT = 1.4;
    // The banner crosses the lane the rival tags float in. They stand down while it is up, so the two
    // never garble each other -- a nemesis tag behind "KNOCKED OFF!" could not be read at all.
    this.root.classList.add('flashing');
  }

  /**
   * A small call-out under the banner: up to three stack and each fades on its own, so this is the lane for
   * anything that happens often (KOs, dodges, near misses, chains) -- see the note at the top of src/events.ts.
   */
  pop(text: string, kind = ''): void {
    const box = this.popBox;
    while (box.childElementCount >= POP_MAX) box.firstElementChild?.remove();
    const el = document.createElement('div');
    el.className = `pop ${kind}`;
    el.textContent = text;
    el.addEventListener('animationend', () => el.remove());
    box.appendChild(el);
    // the lane the stack now takes, and the 22 px it climbs as it fades: rival tags keep off it (§3.3.120)
    const lane = box.getBoundingClientRect();
    const room = this.root.getBoundingClientRect();
    const po = this.tags.pops;
    po.l = lane.left - room.left - 4;
    po.r = lane.right - room.left + 4;
    po.t = lane.top - room.top - 26;
    po.b = lane.bottom - room.top + 4;
    po.on = true;
    this.popT = POP_LIFE;
  }

  /** Rider `id` has wound up a swing at the player that lands in `secs`. */
  tell(id: number, secs: number): void {
    this.tellT[id] = secs + 0.05;
  }

  update(w: World, view: RaceView, cash: number, dt: number): void {
    const p = mine(w);
    // on a security shift: runners caught out of the field
    const place = w.chase
      ? `${icon('target')}<b>${w.caught}</b><span>/${w.racers - 1}</span>`
      : `<b>${w.standing}</b><span>/${w.racers}</span>`;
    // over the line after the race was called, a straggler is counted in again: never show 9/8 (§3.3.277)
    const past = !w.chase && w.over && w.standing > w.racers;
    if (place !== this.last.place && !past) {
      this.placeEl.innerHTML = place;
      this.last.place = place;
    }
    const hp = `${p.state === 'down' ? 0 : p.hp}/${p.maxHp}`;
    if (hp !== this.last.hp) {
      this.last.hp = hp;
      const cur = p.state === 'down' ? 0 : p.hp;
      this.hpEl.innerHTML = Array.from({ length: p.maxHp }, (_, i) => `<i class="${i < cur ? 'on' : ''}"></i>`).join(
        '',
      );
    }
    if (cash !== this.last.cash) {
      this.cashEl.textContent = money(cash);
      this.last.cash = cash;
    }
    // speedometer: 0 while off the scooter; yellow past the scooter's top speed (a ramp's boost)
    this.speedT -= dt;
    if (this.speedT <= 0) {
      this.speedT = 0.12;
      const kmh = p.state === 'ride' ? Math.round(p.speed * 3.6) : 0;
      const txt = String(kmh);
      if (txt !== this.speedEl.textContent) this.speedEl.textContent = txt;
      const fast = p.state === 'ride' && p.speed > p.top + 0.5;
      cls(this.speedEl, 'fast', fast);
    }
    // progress
    const len = w.length;
    // in thousandths of the bar: a finer step than a phone can show, and the write is skipped between them
    const prog = Math.round(Math.min(1, Math.max(0, p.z / len)) * 1000);
    if (prog !== this.last.fill) {
      this.last.fill = prog;
      this.fill.style.clipPath = `inset(0 ${100 - prog / 10}% 0 0)`;
    }
    for (let i = 0; i < w.riders.length; i++) {
      if (w.chase) cls(this.dots[i], 'gone', w.riders[i].state === 'away'); // a runner caught
      const px = Math.round(Math.min(1, Math.max(0, w.riders[i].z / len)) * this.barW);
      if (px === this.dotPx[i]) continue;
      this.dotPx[i] = px;
      this.dots[i].style.transform = `translate(${px}px, -50%)`;
    }
    if (this.popT > 0 && (this.popT -= dt) <= 0) this.tags.pops.on = false;
    this.tags.update(w, view, this.tellT);
    // slap reach indicators
    let left = false;
    let right = false;
    if (p.state === 'ride') {
      const reach = ATTACK.reachX + armReach(w, p) + 0.3;
      for (const o of w.riders) {
        if (o === p || o.state !== 'ride') continue;
        const dx = o.x - p.x;
        if (Math.abs(o.z - p.z) > ATTACK.reachZ + 0.3 || Math.abs(dx) > reach || Math.abs(dx) < ATTACK.minX) continue;
        if (dx > 0) right = true;
        else left = true;
      }
    }
    if (left !== this.last.slapL) {
      this.slapL.classList.toggle('on', left);
      this.last.slapL = left;
    }
    if (right !== this.last.slapR) {
      this.slapR.classList.toggle('on', right);
      this.last.slapR = right;
    }
    // a swing coming in: which side to get away from
    let incL = false;
    let incR = false;
    for (let i = 0; i < this.tellT.length; i++) {
      if (this.tellT[i] <= 0 || i === me()) continue;
      this.tellT[i] -= dt;
      const r = w.riders[i];
      if (r.state !== 'ride' || p.state !== 'ride') {
        this.tellT[i] = 0;
        continue;
      }
      if (r.x > p.x) incR = true;
      else incL = true;
    }
    if (incL !== this.last.incL) {
      this.incL.classList.toggle('on', incL);
      this.last.incL = incL;
    }
    if (incR !== this.last.incR) {
      this.incR.classList.toggle('on', incR);
      this.last.incR = incR;
    }
    // heat: a star per level, the next one filling in; redrawn when its quarter-star key moves
    const lit = Math.floor(w.heat);
    const heat = w.heat < 0.05 ? -1 : lit * 5 + Math.round((w.heat - lit) * 4);
    if (heat !== this.last.heat) {
      this.last.heat = heat;
      this.heatEl.innerHTML =
        heat < 0
          ? ''
          : Array.from(
              { length: 3 },
              (_, i) =>
                `<i style="opacity:${i < lit ? 1 : i === lit ? 0.2 + 0.6 * (w.heat - lit) : 0.15}">${icon('star')}</i>`,
            ).join('');
      cls(this.heatEl, 'hot', lit >= 2);
    }
    // a rival hunting the leader from behind: who and how far back, the line written only when either moves
    let chase = -1;
    let back = 0;
    if (p.state !== 'away') {
      for (let i = 0; i < w.riders.length; i++) {
        const r = w.riders[i];
        back = Math.round(p.z - r.z);
        if (r.huntT > 0 && r.state === 'ride' && p.z - r.z > 4) {
          chase = i * 100000 + back;
          break;
        }
      }
    }
    if (chase !== this.last.chaser) {
      this.last.chaser = chase;
      if (chase >= 0) {
        const r = w.riders[Math.floor(chase / 100000)];
        this.chaser.innerHTML = `${nameOf(r)} ${icon('up')} ${t('unitM', { n: back })}`;
      }
      cls(this.chaser, 'on', chase >= 0);
    }
    const taunt = w.tauntT > 0 && p.state === 'ride';
    if (taunt !== this.tauntOn) {
      this.tauntOn = taunt;
      this.tauntBtn.classList.toggle('on', taunt);
    }
    // the brake button follows what the player is actually pressing, not what the device could do: a
    // keyboard player has S and Down and needs no button, a finger or a mouse has nothing else
    const brake = p.state === 'ride' && controlKind() !== 'key';
    if (brake !== this.brakeOn) {
      this.brakeOn = brake;
      this.brakeBtn.classList.toggle('on', brake);
    }
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) {
        this.banner.className = 'banner';
        this.root.classList.remove('flashing');
      }
    }
  }
}
