// What the rivals say (§3.3.108): each has three lines -- one for its habit's big moment (the sim's 'trait'
// event, src/sim/traits.ts), one for knocking the player off, one for being hit by them. A line is shown
// in the speaker's own name-tag spot (Talk.say, on hudtags.ts Tags): over its head, never the middle of the view,
// never on the player. Lazy (src/view/rivalsLoad.ts), and so is each language's table of lines.
//
// Rare on purpose, so a line is an event and not a chatter track: one rival speaks at a time, the whole
// field keeps GAP seconds between two lines, and one rival PER seconds between two of its own. Only a
// rival within the player's reach speaks; one further off would be talking to nobody.

import type { SimEvent } from '../sim/types';
import type { World } from '../sim/world';
import type { Tags } from './hudtags';
import { me, mine } from './me';
import { getLang, type Lang } from '../i18n';
import { load } from '../lazy';
import type { Gear, Lines } from '../i18n/talk.en';

/** Seconds a line stays up, seconds the field keeps quiet after one, seconds before the same rival speaks again. */
export const SHOW = 2.2;
export const GAP = 7;
export const PER = 16;
/** Seconds a boss' wind-up shout stays up: its whole wind-up (src/sim/fun.ts BOSS_MOVE.wind) and a little. */
const CUE = 1.6;
/** How far behind (m, negative) and ahead the speaker may be: within the player's reach, where tags show solid. */
const NEAR_BACK = -6;
const NEAR_AHEAD = 14;

/** Which line: the habit's big moment, the player knocked off, hit by the player. Lower is said first. */
export enum Say {
  Moment = 0,
  Ko = 1,
  Hit = 2,
}

type Table = { LINES: Lines; GEAR: Gear };
const TABLES: Record<Lang, () => Promise<Table>> = {
  en: () => import('../i18n/talk.en'),
  zh: () => import('../i18n/talk.zh'),
  de: () => import('../i18n/talk.de'),
  fr: () => import('../i18n/talk.fr'),
  es: () => import('../i18n/talk.es'),
  it: () => import('../i18n/talk.it'),
  pt: () => import('../i18n/talk.pt'),
  pl: () => import('../i18n/talk.pl'),
  ru: () => import('../i18n/talk.ru'),
  ja: () => import('../i18n/talk.ja'),
  ko: () => import('../i18n/talk.ko'),
  vi: () => import('../i18n/talk.vi'),
  tr: () => import('../i18n/talk.tr'),
  th: () => import('../i18n/talk.th'),
  id: () => import('../i18n/talk.id'),
};

const loaded = new Map<Lang, Table>();
const pending = new Map<Lang, Promise<Table | null>>();

/** Fetch a language's table once; a failure is forgotten, so the next ask tries again. */
function fetchTable(lang: Lang): Promise<Table | null> {
  let p = pending.get(lang);
  if (!p) {
    p = load(`talk.${lang}`, TABLES[lang], { loud: false }).then((m) => {
      if (m) loaded.set(lang, m);
      else pending.delete(lang);
      return m;
    });
    pending.set(lang, p);
  }
  return p;
}

/** The table in the language being read, or null while it is on its way (or failed: tried next race). */
function table(): Table | null {
  const lang = getLang();
  const got = loaded.get(lang);
  if (!got) void fetchTable(lang);
  return got ?? null;
}
const lines = () => table()?.LINES ?? null;
/** §3.3.110: the new weapons' names, the rides' knacks and the bosses' shouts, or null while on their way. */
export const gearText = (): Gear | null => table()?.GEAR ?? null;
/** The same, waited for (the book names every weapon, §3.3.120); null if it could not be fetched. */
export const gearLoad = async (): Promise<Gear | null> => (await fetchTable(getLang()))?.GEAR ?? null;

/** Which rival says which line for an event, or null. Rivals are riders 1..7 (C.ROSTER order); thugs keep quiet. */
export function speaker(e: SimEvent, w: World): { who: number; say: Say } | null {
  let who = -1;
  let say = Say.Moment;
  if (e.type === 'trait') who = e.rider;
  else if (e.type === 'hit' && e.to === me() && e.ko) {
    who = e.from;
    say = Say.Ko;
  } else if (e.type === 'hit' && e.from === me()) {
    who = e.to;
    say = Say.Hit;
  } else return null;
  const r = w.riders[who];
  if (who < 1 || who > 7 || !r || r.thug || r.isPlayer || r.state !== 'ride') return null;
  const dz = r.z - mine(w).z;
  return dz < NEAR_BACK || dz > NEAR_AHEAD ? null : { who, say };
}

/** One race's talk. note() every event; tick() once per sim tick after them. */
export class Talk {
  private quietTo = 0;
  private readonly next: number[] = [];
  private pick: { who: number; say: Say } | null = null;
  private cue: { who: number; line: string } | null = null;
  private speaking = -1;
  /** When the line up now comes down, and the speaker's name, to put back then. */
  private until = 0;
  private name = '';

  constructor(
    private readonly tags: Tags,
    private readonly w: World,
  ) {
    lines(); // fetch them now, so the first line has them
  }

  note(e: SimEvent): void {
    // a boss winding up its move (§3.3.110) shouts it, whatever else is being said: it is the warning
    if (e.type === 'bossWind') {
      const cue = gearText()?.cue[e.move];
      if (cue) this.cue = { who: e.rider, line: cue };
      return;
    }
    const s = speaker(e, this.w);
    if (!s || this.w.time < (this.next[s.who] ?? 0)) return;
    // the habit's moment is the line worth hearing: it wins a tick it shares with a hit (Dent's grudge is both)
    if (!this.pick || s.say < this.pick.say) this.pick = s;
  }

  tick(): void {
    const w = this.w;
    const now = w.time;
    if (this.speaking >= 0 && now >= this.until) this.say(-1, '');
    if (this.cue) {
      this.say(this.cue.who, this.cue.line);
      this.cue = null;
      this.until = now + CUE;
      this.quietTo = now + CUE;
    }
    const s = this.pick;
    this.pick = null;
    if (!s || now < this.quietTo) return;
    const line = lines()?.[s.who - 1]?.[s.say];
    if (!line) return;
    this.say(s.who, line);
    this.until = now + SHOW;
    this.quietTo = now + GAP;
    this.next[s.who] = now + PER;
  }

  /**
   * Rider `who` says `line` in its tag's spot -- over its own head, never the middle of the view, never on
   * the player -- and whoever spoke before gets its name back. `who` -1: just the name back.
   */
  private say(who: number, line: string): void {
    const tags = this.tags;
    const was = tags.tag(this.speaking);
    if (was) {
      was.textContent = this.name;
      was.classList.remove('say');
      tags.measure(this.speaking);
    }
    const l = tags.tag(who);
    this.speaking = l ? who : -1;
    tags.loud = this.speaking;
    if (!l) return;
    this.name = l.textContent ?? '';
    l.textContent = line;
    l.classList.add('say');
    tags.measure(who); // one layout a line, GAP seconds apart at the most
  }
}
