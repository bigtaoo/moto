// What carries over between races: cash, upgrades, grudges, the career, the feuds. Stored through
// src/saveStore.ts as one JSON string.

import type { Upgrades } from './sim/types';
import { ROSTER, WEAPON, type WeaponKind } from './sim/config';
import { DIVISIONS, TIERS, VEHICLES, UPGRADE_MAX } from './sim/ladder';
import { newCup, readCup, GATE_AT, FIRST_CUP, type Cup } from './cup';
import { newFeud, type Feud } from './feud';
import { TUNE_MAX } from './tune';
import { store } from './saveStore';
import { newPlayerId } from './collect';
import { readDaily, today, type Daily } from './daily';
import { daysLeft, MOST_DAYS, primeClock, seenDay, SPARE_DAYS } from './clock';
import { newDailyRace, readDailyRace, type DailyRace } from './dailyRace';
import type { QualityMode } from './view/quality';
import { isLang, type Lang } from './i18n';
import { newStreak, ACH_IDS, type Streak, type Life } from './rewards';
import { migrate, SAVE_V, type RawSave } from './saveVersions';
import { newProf, readProf, type Prof } from './profile';
import type { Pit } from './pit';
import { SYSTEMS, type Sys } from './opens';
import { newTmr, readTmr, type Tmr } from './tomorrow';

export interface Save {
  /** The save's format version (src/saveVersions.ts); a save without one is v0. */
  v: number;
  cash: number;
  /**
   * The wardrobe's own purse (3.3.79): what showing off pays -- near misses, KO chains, riders bowled over,
   * taunts, the boss' bounty -- kept apart from the race money, and the only money paints and hats take.
   */
  show: number;
  up: Upgrades;
  grudges: number[];
  races: number;
  /** T01 (v5): races run, ever -- kept through a rebuild and a deleted save; with `at`, how far a copy has got. */
  played: number;
  /** T01 (v5): when this save was written (ms since 1970); 0 before v5. */
  at: number;
  /** §3.3.120: the latest UTC day the game has seen, which src/clock.ts holds the clock at; 0 before. */
  clock: number;
  /** §3.3.206: how many new days it may still come to before a race is run (src/clock.ts `daysLeft`). */
  clockLeft: number;
  best: number;
  /** Division index into DIVISIONS: where this cup is being run. */
  div: number;
  /** The highest division reached this season. The cup may be run at any division up to it (3.3.69). */
  reach: number;
  cup: Cup;
  /** Times the top division's cup was won. */
  titles: number;
  /** Top-three cups in a row at a season's last division, towards `GATE_AT` (src/career.ts). */
  gate: number;
  /** Levels past the career: titles in the last season's top division (C.ENDLESS). */
  endless: number;
  feud: Feud;
  /** Season (C.TIERS index). */
  tier: number;
  /** Vehicles owned (C.VEHICLES indexes) and the one ridden. */
  garage: { cur: number; owned: number[] };
  /** Paint jobs owned (src/shop.ts PAINTS indexes) and the one worn. */
  paint: { cur: number; owned: number[] };
  /** Hats owned (src/shop.ts HATS indexes; 0 is none) and the one worn. */
  hat: { cur: number; owned: number[] };
  /** The dummy launch's best score (src/sim/launch.ts). */
  launchBest: number;
  /** A weapon bought for the next race (src/shop.ts), spent when that race pays out. */
  carry: WeaponKind | null;
  /** Levels fitted for the next race only (src/tune.ts), spent when that race pays out. */
  tune: { top: number; steer: number; hp: number };
  /** How dented the ride is, 0 (mint) to 1 (a wreck); it costs levels until it is repaired (src/tune.ts). */
  wear: number;
  /** The player's own sound switch (the host's is separate and not saved). */
  muted: boolean;
  /** Sessions started (analytics: the session number) and the day (UTC days since 1970) of the first one. */
  sessions: number;
  firstDay: number;
  /**
   * This player, for our own collector (src/collect.ts). A random id and nothing else: it says that
   * two sessions are the same save, which is all a retention reading needs, and it is what lets a
   * host with no backend of its own (CrazyGames) tell a returning player from a new one. An old save
   * gets one the first time it is read here.
   */
  uid: string;
  /** The pause menu's switches: music and effects apart (under the sound switch), and the graphics setting. */
  musicOff: boolean;
  sfxOff: boolean;
  /** Phone vibration switched off (src/haptics.ts). */
  hapticsOff: boolean;
  quality: QualityMode;
  /** The language the player picked in the settings card, or null to follow the platform (src/i18n). */
  lang: Lang | null;
  /** Calm motion (src/view/motion.ts): the player's pick, or null to follow the system's reduce-motion. */
  calm: boolean | null;
  /** Today's challenges and first win (src/daily.ts). */
  daily: Daily;
  /** The daily challenge race: today's best score and runs (src/dailyRace.ts). */
  drace: DailyRace;
  /** Every daily race's best score added up: what the public daily board ranks (3.3.77). */
  dpts: number;
  /** Days in a row the game was opened, and what today's visit paid (src/rewards.ts). */
  streak: Streak;
  /** Achievements won (src/rewards.ts ids) and the lifetime counts they need. */
  ach: string[];
  life: Life;
  /** S11, settings' second page: music and effects volume (0..1, under their switches), colour-blind shapes, the key preset (0 or 1, src/view/input.ts setKeyset). */
  musicVol: number;
  sfxVol: number;
  cb: boolean;
  keys: number;
  /** S11: the profile page's own counts (src/profile.ts). */
  prof: Prof;
  /** Times the career was rebuilt from nothing (S13, src/rebirth.ts): the badge, and what each race pays. */
  reborn: number;
  /** The pit's services bought for the races ahead (S13); src/pit.ts checks each field where it reads it. */
  pit: Pit;
  /** S14: back items owned (src/shop.ts BACKS indexes; 0 is none) and the one worn. */
  back: { cur: number; owned: number[] };
  /** S14: the weekly tasks, the book and the new achievements; src/col.ts checks it where it is read. */
  col: Record<string, unknown>;
  /** S16: what the store sold and the ads lent (`noAds`, `starter`, `trial`, `ads`; T13 `packDue`), checked
   *  field by field on read (T01); src/platformPay.ts, src/adSlots.ts and src/adCap.ts use them. */
  mon: Record<string, unknown>;
  /** T06: systems an older save had open that today's table (src/opens.ts) opens later; kept for good. */
  open: Sys[];
  /** T11: the progress track, the week's event and the welcome back (src/live.ts checks it where it is read). */
  live: Record<string, unknown>;
  /** S19: tomorrow's gift and the day's races (src/tomorrow.ts). */
  tmr: Tmr;
  /** G01 (v7): the crash lab, one part per department; each checks its own where it is read (src/lab/). */
  lab: Record<string, unknown>;
}

/** The most cash (or show money) a save holds: far past any career's, and still whole to the dollar when a prize is
 *  added or a price taken off, which 1e308 is not (§3.3.215). */
export const MOST_CASH = 1e15;
/** An object field kept as it is (a lazy chunk checks what is inside); anything else is a fresh `{}`. */
const rec = <T>(v: T): NonNullable<T> => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as NonNullable<T>;
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/** T01: how many paints, hats and back items there are with src/wardrobe.ts in (a test holds these to it). */
export const LOOKS = { paint: 109, hat: 29, back: 8 } as const;

/** T01: `mon`, field by field -- what a lazy chunk reads from it is the right type; anything else is left. */
function readMon(m: Record<string, unknown>): Record<string, unknown> {
  const out = { ...m };
  for (const k of ['noAds', 'starter', 'packDue'] as const) if (out[k] !== true) delete out[k];
  if (!whole(out.trial) || out.trial >= VEHICLES.length) delete out.trial;
  const a = rec(out.ads) as { day?: unknown; n?: unknown };
  const n: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec(a.n))) if (whole(v)) n[k] = v;
  if (whole(a.day)) out.ads = { day: a.day, n };
  else delete out.ads;
  return out;
}

/** T01: what a save from a newer build holds that this one does not know, put back when it is written. */
const unknown = new WeakMap<Save, Record<string, unknown>>();

function readFeud(f: Partial<Feud> | undefined): Feud {
  const out = newFeud();
  if (!f) return out;
  if (Array.isArray(f.beef))
    f.beef.forEach((b, i) => {
      if (i < out.beef.length) out.beef[i] = Math.max(0, num(b));
    });
  const n = f.nemesis;
  if (n && n.id >= 1 && n.id < out.beef.length)
    out.nemesis = { id: Math.floor(n.id), hurt: num(n.hurt), paid: num(n.paid) };
  out.broken = num(f.broken);
  return out;
}

/** The save from its JSON (null or junk: a fresh one). */
export const parseSave = (raw: string | null): Save => readSave(raw).save;

/**
 * The save from its JSON, and whether that JSON could be read. `ok` is false only for a save that was there
 * and is not JSON (or not an object): no save at all is a new player, `ok`. A field holding junk is not a
 * broken save -- it falls back to its default and the rest is kept.
 */
export function readSave(raw: string | null): { save: Save; ok: boolean } {
  const fresh: Save = {
    v: SAVE_V,
    cash: 0,
    show: 0,
    up: { top: 0, steer: 0, hp: 0 },
    grudges: [],
    races: 0,
    played: 0,
    at: 0,
    clock: 0,
    clockLeft: SPARE_DAYS,
    best: 0,
    div: 0,
    reach: 0,
    cup: newCup(FIRST_CUP),
    titles: 0,
    gate: 0,
    endless: 0,
    feud: newFeud(),
    tier: 0,
    garage: { cur: 0, owned: [0] },
    paint: { cur: 0, owned: [0] },
    hat: { cur: 0, owned: [0] },
    launchBest: 0,
    carry: null,
    tune: { top: 0, steer: 0, hp: 0 },
    wear: 0,
    muted: false,
    sessions: 0,
    firstDay: 0,
    uid: newPlayerId(),
    musicOff: false,
    sfxOff: false,
    hapticsOff: false,
    quality: 'auto',
    lang: null,
    calm: null,
    daily: readDaily(null, today()),
    drace: newDailyRace(today()),
    dpts: 0,
    streak: newStreak(),
    ach: [],
    life: { kos: 0, wins: 0 },
    musicVol: 1,
    sfxVol: 1,
    cb: false,
    keys: 0,
    prof: newProf(),
    reborn: 0,
    pit: {},
    back: { cur: 0, owned: [0] },
    col: {},
    mon: {},
    open: [],
    live: {},
    tmr: newTmr(),
    lab: { core: { played: 0 } },
  };
  if (!raw) return { save: fresh, ok: true };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { save: fresh, ok: false };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { save: fresh, ok: false };
  try {
    const s = migrate(parsed as RawSave) as Partial<Save>;
    // a reload drops an exam not ridden yet: the cup it broke off goes on (src/lab/licence/rules.ts `callOff`)
    // X04: or, where an older version kept no cup, a new one
    const desk: { on?: unknown } = rec(rec(s.lab).licence);
    const on = rec(desk.on) as Partial<Save> & { paper?: unknown };
    if (on.paper === 'exam' && (s.cup?.of === 1 || on.races === s.races)) {
      Object.assign(s, { cup: on.cup, div: on.div ?? s.div, gate: on.gate ?? s.gate });
      desk.on = null;
    }
    const cup = readCup(s.cup);
    const lvl = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(num(v))));
    const owned = [0];
    if (Array.isArray(s.garage?.owned))
      for (const v of s.garage.owned)
        if (Number.isInteger(v) && v > 0 && v < VEHICLES.length && !owned.includes(v)) owned.push(v);
    const cur = Number(s.garage?.cur);
    /** A wardrobe: what's owned (index 0 always) and what's worn, of `n` things. */
    const kept = (k: { cur?: unknown; owned?: unknown } | undefined, n: number) => {
      const own = [0];
      if (Array.isArray(k?.owned))
        for (const v of k.owned) if (Number.isInteger(v) && v > 0 && v < n && !own.includes(v)) own.push(v);
      const c = Number(k?.cur);
      return { cur: own.includes(c) ? c : 0, owned: own };
    };
    /** A count or amount: a whole number, 0 to MOST_CASH (junk, NaN or a negative is 0). */
    const count = (v: unknown) => Math.max(0, Math.min(MOST_CASH, Math.floor(num(v))));
    /** A volume, 0..1; a missing one is full. */
    const vol = (v: unknown) => (v === undefined ? 1 : Math.max(0, Math.min(1, num(v))));
    // a rival id the race can look up: anything else would throw at the finish, after the race had paid out
    const grudges = Array.isArray(s.grudges)
      ? s.grudges.filter((n, i, a) => Number.isInteger(n) && n >= 1 && n <= ROSTER.length && a.indexOf(n) === i)
      : [];
    const div = Math.max(0, Math.min(DIVISIONS.length - 1, Math.floor(num(s.div))));
    // gone or broken: as many as a new save has
    const clockLeft =
      Number(s.clockLeft) >= 0 && s.clockLeft !== null ? Math.min(MOST_DAYS, count(s.clockLeft)) : SPARE_DAYS;
    primeClock(count(s.clock), clockLeft); // before today() below: a clock put back since the last write is held
    const save: Save = {
      v: Math.max(SAVE_V, count(s.v)),
      cash: count(s.cash),
      // a save from before 3.3.79 has its flair money already spent or sitting in `cash`: the show purse
      // starts empty rather than being paid twice
      show: count(s.show),
      up: {
        top: lvl(s.up?.top, UPGRADE_MAX.top),
        steer: lvl(s.up?.steer, UPGRADE_MAX.steer),
        hp: lvl(s.up?.hp, UPGRADE_MAX.hp),
      },
      grudges,
      races: count(s.races),
      played: count(s.played),
      at: count(s.at),
      clock: count(s.clock),
      clockLeft,
      best: count(s.best),
      div,
      // never short of where it stands (a save from before 3.3.69 has no reach: it has been everywhere up to there)
      reach: Math.max(div, Math.min(DIVISIONS.length - 1, count(s.reach))),
      cup,
      titles: count(s.titles),
      gate: Math.min(GATE_AT - 1, count(s.gate)),
      endless: Math.min(999, count(s.endless)),
      feud: readFeud(s.feud),
      tier: Math.max(0, Math.min(TIERS.length - 1, Math.floor(num(s.tier)))),
      garage: { cur: owned.includes(cur) ? cur : 0, owned },
      // S14: the lists are longer once src/wardrobe.ts is in, which may be after this read: LOOKS has them
      paint: kept(s.paint, LOOKS.paint),
      hat: kept(s.hat, LOOKS.hat),
      launchBest: count(s.launchBest),
      carry: typeof s.carry === 'string' && Object.keys(WEAPON).includes(s.carry) ? s.carry : null,
      tune: { top: lvl(s.tune?.top, TUNE_MAX), steer: lvl(s.tune?.steer, TUNE_MAX), hp: lvl(s.tune?.hp, TUNE_MAX) },
      wear: Math.max(0, Math.min(1, num(s.wear))),
      muted: s.muted === true,
      sessions: count(s.sessions),
      firstDay: count(s.firstDay),
      uid: typeof s.uid === 'string' && /^[a-z0-9]{1,40}$/.test(s.uid) ? s.uid : newPlayerId(),
      musicOff: s.musicOff === true,
      sfxOff: s.sfxOff === true,
      hapticsOff: s.hapticsOff === true,
      quality: s.quality === 'low' || s.quality === 'high' ? s.quality : 'auto',
      lang: isLang(s.lang) ? s.lang : null,
      calm: typeof s.calm === 'boolean' ? s.calm : null,
      daily: readDaily(s.daily, today()),
      drace: readDailyRace(s.drace, today()),
      dpts: count(s.dpts),
      streak: {
        day: count(s.streak?.day),
        n: count(s.streak?.n),
        pay: count(s.streak?.pay),
        doubled: s.streak?.doubled === true,
        lost: count(s.streak?.lost),
        mendWk: count(s.streak?.mendWk),
      },
      ach: Array.isArray(s.ach) ? ACH_IDS.filter((id) => s.ach?.includes(id)) : [],
      life: { kos: count(s.life?.kos), wins: count(s.life?.wins) },
      musicVol: vol(s.musicVol),
      sfxVol: vol(s.sfxVol),
      cb: s.cb === true,
      keys: s.keys === 1 ? 1 : 0,
      prof: readProf(s.prof),
      reborn: count(s.reborn),
      pit: rec(s.pit),
      back: kept(s.back, LOOKS.back),
      col: rec(s.col),
      mon: readMon(rec(s.mon)),
      open: Array.isArray(s.open) ? SYSTEMS.filter((k) => (s.open as unknown[]).includes(k)) : [],
      live: rec(s.live),
      tmr: readTmr(s.tmr),
      lab: rec(s.lab),
    };
    if (save.v > SAVE_V) {
      const more: Record<string, unknown> = {};
      for (const k of Object.keys(s)) if (!(k in save)) more[k] = (s as Record<string, unknown>)[k];
      unknown.set(save, more);
    }
    return { save, ok: true };
  } catch {
    // JSON that parsed but that a check above tripped on: still the player's, so it counts as unreadable
    return { save: fresh, ok: false };
  }
}

export function storeSave(s: Save): void {
  s.at = Date.now();
  s.clock = seenDay();
  s.clockLeft = daysLeft();
  const more = unknown.get(s);
  store.write(JSON.stringify(more ? { ...more, ...s } : s));
}
