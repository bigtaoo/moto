// What each sim event looks and sounds like: the HUD's call-outs, the hit effects, the camera's shake, the
// hitstop and the slow-motion beat. The race's end ('over') is the game flow's, in src/app/director.ts.
//
// Two call-out lanes, and which one a message takes matters (round 13's measurement, doc 3.3.28):
// `hud.flash` is the one banner, so a second flash wipes the first; `hud.pop` stacks up to three, each
// living out its own second. So the banner is for what happens a handful of times a race and changes how
// you ride -- a fall, security, a hunt, the nemesis -- and everything that repeats (a KO, a dodge, a
// weapon picked up, a jump) goes to the pops, where it can be read next to the one before it.

import type { World } from '../sim/world';
import type { ShoveInto, SimEvent } from '../sim/types';
import * as C from '../sim/config';
import type { RaceView } from './scene';
import type { Hud } from './hud';
import { sfx } from './audio';
import { panOf, panSide } from './ear';
import * as tele from '../telemetry';
import { REVENGE_PAY } from '../feud';
import { FIRST_KO_PAY } from '../rewards';
import { t, ord } from '../i18n';
import { tl } from '../i18n/late';
import { buzz } from '../haptics';
import { rivals } from './rivalsLoad';
import { BOWL } from '../sim/fun';
import { me, mine, nameOf } from './me';
import { bountyPay } from '../shift';
import type { Feel } from '../loop';

const WEAPON = {
  pan: ['stolePan', 'tookPan', 'fryingPan'],
  bat: ['stoleBat', 'tookBat', 'baseballBat'],
  oil: ['stoleOil', 'tookOil', 'oilCan'],
} as const;
/** [stole it, a rival took it, picked it up]; §3.3.110's weapons are named by the lazy text ('' till it is here). */
function weaponLine(k: C.WeaponKind, i: 0 | 1 | 2, name = ''): string {
  if (k === 'pan' || k === 'bat' || k === 'oil') return t(WEAPON[k][i], { name });
  return rivals()?.gear.line(k, i, name) ?? '';
}
/** Shows a weapon line, or nothing when it is '' (its text not here yet). */
function say(hud: Hud, how: 'pop' | 'flash', text: string, kind?: string): void {
  if (text) hud[how](text, kind);
}
const INTO = {
  car: 'intoTraffic',
  cones: 'intoCones',
  wall: 'intoWall',
  oil: 'intoOil',
  cow: 'intoCow',
} as const;
/** §3.3.213: what only the class roads have is in the late words, and so is G17's suitcase. */
const INTO_LATE = {
  bag: 'intoBag',
  lift: 'intoLift',
  puddle: 'intoPuddle',
  tug: 'intoTug',
  sled: 'intoSled',
  wrong: 'intoWrong',
} as const;
const has = <T extends object>(map: T, key: PropertyKey): key is keyof T => key in map;
/** What a rival was made to fall over. */
const into = (c: ShoveInto): string =>
  has(INTO, c) ? t(INTO[c], { n: C.SHOVE_BONUS }) : tl(INTO_LATE[c], { n: C.SHOVE_BONUS });
const FELL = {
  ko: 'knockedOff',
  car: 'wipeout',
  wall: 'slammed',
  cones: 'cones',
  oil: 'slipped',
  cow: 'moo',
  bag: 'slipped',
} as const;
const FELL_LATE = {
  lift: 'crashLift',
  puddle: 'crashPuddle',
  tug: 'crashTug',
  sled: 'crashSled',
  wrong: 'crashWrong',
} as const;
type Fall = keyof typeof FELL | keyof typeof FELL_LATE;
const fell = (c: Fall): string => (has(FELL, c) ? t(FELL[c]) : tl(FELL_LATE[c]));

/** T10: real seconds of slow motion as the player crosses the line (§3.3.126: about 0.65 s on the clock). */
const FINISH_SLOW = 1;

/** T10: how hard a fall throws the player, 0..1: a car always all the way, a hit or a wall by the speed. */
function knockPower(cause: Fall, speed: number): number {
  if (cause === 'car' || cause === 'wrong') return 1;
  if (cause === 'oil' || cause === 'cones' || cause === 'puddle' || cause === 'bag') return 0;
  return Math.max(0, Math.min(1, (speed - 18) / 14));
}

/** Falls this session the bowling tip was shown on (it stops at 2, or once the player has bowled someone). */
let bowlTips = 0;

export function react(e: SimEvent, w: World, view: RaceView, hud: Hud, feel: Feel): void {
  const near = (id: number) => id === me() || Math.abs(w.riders[id].z - mine(w).z) < 28;
  switch (e.type) {
    case 'go':
      hud.flash(t('go'), 'go start');
      sfx.beep(true);
      break;
    case 'swing':
      view.riders[e.rider].swing(e.side, e.windup * C.DT);
      if (e.rider !== me() && e.aim === 0) {
        hud.tell(e.rider, e.windup * C.DT);
        sfx.tell();
        setTimeout(() => sfx.whoosh(), Math.max(0, (e.windup - C.ATTACK.windup) * C.DT * 1000));
      } else if (near(e.rider)) sfx.whoosh();
      break;
    case 'whiff':
      if (e.dodged) {
        hud.pop(t('dodged'));
        sfx.dodge();
      }
      break;
    case 'steal':
      if (e.from === me()) {
        say(hud, 'pop', !e.took ? t('knockedLoose') : weaponLine(e.kind, 0));
        sfx.pickup();
      } else if (e.to === me())
        say(hud, 'flash', !e.took ? t('weaponLoose') : weaponLine(e.kind, 1, nameOf(w.riders[e.from])), 'bad');
      break;
    case 'shove':
      if (e.from === me()) {
        feel.slow = 0.6;
        view.shake(0.35);
        buzz(35);
        if (e.to === w.nemesis)
          hud.flash(t('revenge', { n: Math.round(REVENGE_PAY * w.div.prize) + C.SHOVE_BONUS }), 'ko');
        else if (w.grudgeKos > feel.lastGrudgeKos) {
          feel.lastGrudgeKos = w.grudgeKos;
          hud.flash(t('grudgeSettled', { n: C.GRUDGE_BONUS + C.SHOVE_BONUS }), 'ko');
        } else if (!w.chase) hud.flash(into(e.into), 'ko');
      }
      break;
    case 'hit': {
      const v = w.riders[e.to];
      view.riders[e.to].hit(e.side, e.ko);
      view.fx.sparks(v.x - e.side * 0.3, 1.5, v.z, e.side, e.ko, Math.random);
      view.fx.pow(v.x - e.side * 0.35, 1.55, v.z, e.ko);
      const ours = e.from === me() || e.to === me();
      if (ours) {
        // §3.3.165: a rival's glancing hit on the player shakes and flashes but no longer stops the picture --
        // it was half the freezes of a race, each one a stall and a catch-up the player did nothing to earn
        if (e.ko || e.from === me()) feel.hitstop = e.ko ? 0.1 : 0.055;
        view.shake(e.to === me() ? 0.45 : 0.22);
        if (e.to === me()) view.flash(e.ko ? 0.9 : 0.6);
        buzz(e.to === me() ? (e.ko ? 70 : 30) : e.ko ? 45 : 15);
      }
      // a full haymaker landing: a longer freeze and a bigger jolt
      if (e.from === me() && e.power >= 1) {
        feel.hitstop = 0.13;
        view.shake(0.4);
        buzz(55);
        hud.pop(t('haymaker'), 'big');
      }
      // the nemesis going down is the race's moment: let it play slowly
      if (e.from === me() && e.ko && e.to === w.nemesis) feel.slow = 0.5;
      // T08: heard from where the one taking it is on screen
      const at = panOf(view.riders[e.to]?.root);
      if (near(e.to)) sfx.thunk(e.ko, at);
      // S08: the one taking it squeaks -- when the player is in it, or it's a knockout nearby
      if (ours || (e.ko && near(e.to))) sfx.ouch('hit', e.to === me() ? 1 : 0.7, at);
      if (e.from === me() && e.counter && !e.ko) hud.flash(t('counter'), 'ko');
      if (e.from === me() && e.ko && feel.firstKo && !w.chase) {
        feel.firstKo = false;
        hud.flash(t('firstKo', { n: FIRST_KO_PAY + C.KO_BONUS }), 'ko');
      } else if (e.from === me() && e.ko) {
        if (e.to === w.nemesis)
          hud.flash(t('revenge', { n: Math.round(REVENGE_PAY * w.div.prize) + C.KO_BONUS }), 'ko');
        else if (w.grudgeKos > feel.lastGrudgeKos) {
          feel.lastGrudgeKos = w.grudgeKos;
          hud.flash(t('grudgeSettled', { n: C.GRUDGE_BONUS + C.KO_BONUS }), 'ko');
        } else if (!w.chase) hud.pop(t('ko', { n: C.KO_BONUS }), 'big'); // 12 a race: the pops, so it can't wipe the banner
      }
      break;
    }
    case 'crash': {
      const r = w.riders[e.rider];
      view.riders[e.rider].setDown(true, e.vx < 0 ? -1 : 1);
      view.ragdolls[e.rider].throw(
        r.x,
        r.z,
        e.speed,
        e.vx,
        Math.random,
        e.cause === 'car' || e.cause === 'wrong' ? 1.45 : e.cause === 'wall' || e.cause === 'cones' ? 1.2 : 1,
      );
      if (e.cause === 'cones') view.scatterCones(r.x, r.z);
      if (e.cause === 'puddle') view.fx.spray(r.x, r.z, e.speed, 24, Math.random, w.night === true);
      else view.fx.dust(r.x, r.z, e.speed, Math.random);
      if (e.rider === me()) {
        tele.crashed(e.cause);
        feel.slow = 0.55;
        view.knocked(knockPower(e.cause, e.speed));
        buzz([45, 40, 90]);
        view.shake(0.8);
        view.flash(1);
        say(hud, 'flash', fell(e.cause), 'bad');
        // the tumbling body can be steered into riders: say so while someone is there to hit
        if (
          bowlTips < 2 &&
          e.speed >= BOWL.minSpeed * 2 &&
          w.riders.some(
            (o) => o.id !== me() && o.state === 'ride' && Math.abs(o.z - r.z - 6) < 8 && Math.abs(o.x - r.x) < 4,
          )
        ) {
          bowlTips++;
          hud.pop(t('bowlTip'));
        }
      }
      if (near(e.rider)) {
        const at = panOf(view.riders[e.rider]?.root);
        sfx.crash(at);
        sfx.ouch('crash', e.rider === me() ? 1 : 0.6, at);
        if (e.cause === 'cow') sfx.moo(1);
        else if (e.cause === 'oil' || e.cause === 'bag') sfx.slip();
        else if (e.cause === 'puddle') sfx.ui('splash', 0.8, 0.8);
        else if (e.cause === 'lift' || e.cause === 'tug' || e.cause === 'sled') sfx.ui('clang', 0.6, 0.8);
      }
      break;
    }
    case 'recover':
      view.riders[e.rider].setDown(false);
      view.ragdolls[e.rider].hide();
      if (near(e.rider)) sfx.ouch('up', e.rider === me() ? 1 : 0.5, panOf(view.riders[e.rider]?.root));
      break;
    case 'pickup':
      if (e.rider === me()) {
        say(hud, 'pop', weaponLine(e.kind, 2));
        sfx.pickup();
      }
      break;
    case 'patrolWarn':
      hud.flash(t('security'), 'warn');
      sfx.siren();
      break;
    case 'patrolLetGo':
      hud.flash(t('fined', { n: e.fine }), 'warn');
      break;
    case 'patrolTicket':
      hud.flash(t('ticket', { n: e.fine }), 'warn');
      sfx.siren();
      buzz(30);
      break;
    case 'hunt':
      hud.flash(t('hunting', { name: nameOf(w.riders[e.rider]) }), 'warn');
      sfx.alarm();
      break;
    case 'ambush':
      hud.flash(t(e.riders.length > 1 ? 'thugs' : 'thug'), 'warn');
      sfx.alarm();
      break;
    case 'caught':
      hud.flash(t('caught', { name: nameOf(w.riders[e.rider]), n: bountyPay(w.div.prize) }), 'ko');
      buzz(25);
      break;
    case 'grudge':
      hud.flash(t('holdsGrudge', { name: nameOf(w.riders[e.rider]) }), 'warn');
      break;
    case 'finish':
      if (e.rider === me()) {
        // over the line after the race was called: placed already, not "9th" of eight (§3.3.277)
        if (!w.over || e.place <= w.racers) hud.flash(t('finished', { o: ord(e.place) }), e.place === 1 ? 'go' : '');
        sfx.coin();
        // a photo finish: someone right on the player's wheel as they cross
        if (w.riders.some((r) => r.id !== me() && !r.finished && mine(w).z - r.z < 5)) feel.slow = 0.6;
        // T10: the roadside camera and a slowed beat as they ride past it (neither when calm)
        view.finishShot();
        feel.slow = Math.max(feel.slow, FINISH_SLOW);
      }
      break;
    case 'sweep':
      hud.flash(t('sweep', { n: e.secs }), 'warn');
      buzz(20);
      break;
    case 'rub': {
      view.fx.scrape(e.x, e.z, Math.random);
      // T08: the player's own rub from the side it is on, a little; anyone else's from where it is on the road.
      // T17: "own" is this machine's rider by id; in a race with other humans `player` is true for all of them.
      const own = e.a === me() || e.b === me();
      const side = e.a === me() ? e.side : -e.side;
      if (own || Math.abs(e.z - mine(w).z) < 20) sfx.scrape(own, own ? 0.35 * side : panSide(e.x - mine(w).x));
      if (own) sfx.tyre(0.5);
      break;
    }
    case 'drop':
      break;
    case 'bowl': {
      const v = w.riders[e.rider];
      view.fx.pow(v.x, 1.2, v.z, true);
      feel.hitstop = 0.07;
      view.shake(0.35);
      buzz(35);
      sfx.thunk(true);
      sfx.pins();
      hud.pop(t('bowled', { n: e.pay }), 'big');
      bowlTips = 2;
      break;
    }
    case 'oil':
      if (near(e.rider)) sfx.glug();
      if (e.rider === me()) hud.flash(t('oilPoured'), 'go');
      break;
    case 'weed': {
      const r = w.riders[e.rider];
      view.fx.dust(r.x, r.z, 10, Math.random);
      // the car park's trolleys and the funfair's teacups come in as this event too (G18a, G18b)
      const kind = w.hazards.find((h) => h.id === e.hazard)?.kind;
      if (near(e.rider)) {
        if (kind === 'cart' || kind === 'cup') sfx.ui('clang', 0.6, kind === 'cup' ? 1.9 : 1.5);
        else sfx.rustle();
      }
      if (e.rider === me()) {
        view.shake(0.25);
        buzz(20);
        say(hud, 'flash', kind === 'cart' ? tl('cartHit') : kind === 'cup' ? tl('cupHit') : t('tumbleweed'), 'bad');
      }
      break;
    }
    case 'taunt':
      sfx.boing();
      sfx.ouch('taunt');
      buzz(15);
      hud.pop(t('taunted', { n: e.pay }), 'big');
      break;
    case 'boss':
      feel.slow = 0.6;
      sfx.fanfare();
      hud.flash(t('bossDown', { n: e.pay }), 'ko');
      break;
    case 'nearMiss':
      hud.pop(t('closeCall', { n: e.pay }));
      sfx.whoosh();
      buzz(12);
      break;
    case 'combo':
      hud.pop(t('combo', { c: e.n, n: e.pay }), 'big');
      break;
    case 'jump':
      if (near(e.rider)) sfx.whoosh();
      if (e.rider === me()) hud.pop(t('air'));
      break;
    case 'land':
      if (near(e.rider)) sfx.thunk(e.stomp >= 0);
      if (e.rider === me()) view.shake(e.stomp >= 0 ? 0.5 : 0.2);
      if (e.stomp >= 0 && e.rider === me()) {
        feel.hitstop = 0.1;
        buzz(45);
        if (e.stomp === w.nemesis) feel.slow = 0.5;
        hud.flash(
          e.stomp === w.nemesis
            ? t('revenge', { n: Math.round(REVENGE_PAY * w.div.prize) + C.KO_BONUS })
            : t('stomped', { name: nameOf(w.riders[e.stomp]), n: C.KO_BONUS }),
          'ko',
        );
      } else if (e.stomp === 0) {
        buzz(60);
        hud.flash(t('landedOn', { name: nameOf(w.riders[e.rider]) }), 'bad');
      }
      break;
  }
}
