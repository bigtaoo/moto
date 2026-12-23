// T17 (§3.3.142): multiplayer from the player's side. The "More" page's tile (src/view/mpSlot.ts, shown only
// once the relay answered) opens this page: the open rooms, a quick start, a room by its code and a room of
// one's own. In a room the page turns into the lobby -- its code to pass on, the clock (30 s at most), who is
// in and how many seats the AI takes, and the host's "start now". The race itself is src/net/mp.ts; this
// controller outlives its page to draw what goes with the race (the edge arrows, the notices) and the
// results after it. One at a time: opening the page again starts afresh.

import type { RaceStart } from '../../server/mpProtocol';
import { Mp, type MpHost, type MpStatus } from './mp';
import { Notes, endText } from './mpNotes';
import { Edges } from './mpEdges';
import { openResults, ownPay, standings } from './mpResults';
import { browseHtml, lobbyHtml, roomsHtml, secsLeft, type LobbyStatus } from './mpViews';
import { openPage } from '../view/subpage';
import { tl } from '../i18n/late';
import * as funnel from '../funnel';
import '../style.mp.css';

/** What the page needs from the game beyond what a race does: where to draw, and how to pay. */
export interface MpPageHost extends MpHost {
  app: HTMLElement;
  /** Add `cash` to the save and keep it. */
  pay(cash: number, place: number): void;
}

/** The rooms are asked for again this often while the page lists them. */
const POLL_MS = 3000;

type Mode = 'quick' | 'create' | 'code' | 'list';

let live: MpRoom | null = null;

/** Open the multiplayer page (the "More" page's tile). */
export function openMp(host: MpPageHost): MpRoom {
  live?.dispose();
  live = new MpRoom(host);
  live.page();
  return live;
}

/**
 * Dev and tests (`__game.mp`, `?mp=`): straight into a room with no page -- `mode` is quick, create or a room
 * code; `goAt` starts a created room as soon as that many are in. Resolves to the race's handle.
 */
export function startMp(host: MpPageHost, mode = 'quick', relay?: string, goAt = 0): Mp {
  live?.dispose();
  live = new MpRoom(host, relay);
  const { mp } = live;
  mp.on((s) => console.info('multiplayer', JSON.stringify(s)));
  if (mode === 'quick') mp.quick();
  else if (mode === 'create') mp.create(goAt);
  else mp.join(mode);
  return mp;
}

export class MpRoom {
  mp: Mp;
  private readonly notes: Notes;
  private el: HTMLElement | null = null;
  private lobby: LobbyStatus | null = null;
  private lobbyAt = 0;
  private poll: ReturnType<typeof setInterval> | undefined;
  private clock: ReturnType<typeof setInterval> | undefined;
  private edges: Edges | null = null;
  private out = new Set<number>();
  private counted = false;
  private told = false;
  private start: RaceStart | null = null;

  constructor(
    private readonly host: MpPageHost,
    private readonly relay?: string,
  ) {
    this.notes = new Notes(host.app);
    this.mp = this.fresh();
  }

  /** A connection of its own: one that ended (a room left, a socket lost) is never used again. */
  private fresh(): Mp {
    const mp = new Mp({ ...this.host, results: (_m, end) => this.results(end) }, this.relay);
    mp.on((s) => this.status(s));
    return mp;
  }

  /** The page with the rooms on it, asking for them now and every few seconds. */
  page(): void {
    const { el } = openPage(this.host.app, tl('mpTitle'), browseHtml());
    this.el = el;
    el.classList.add('mppage');
    const back = el.querySelector('.back') as HTMLButtonElement;
    back.onclick = () => this.leave();
    el.onclick = (e) => {
      if (e.target === el) this.leave();
    };
    this.browse();
  }

  /** Back to the room list (the page opening, or a room left). */
  private browse(): void {
    const el = this.el;
    if (!el) return;
    this.lobby = null;
    clearInterval(this.clock);
    const body = el.querySelector('.pbody') as HTMLElement;
    body.innerHTML = browseHtml();
    const input = body.querySelector('.mpcode') as HTMLInputElement;
    const on = (sel: string, fn: () => void): void => {
      (body.querySelector(sel) as HTMLButtonElement).onclick = fn;
    };
    on('.mpquick', () => this.enter('quick'));
    on('.mpnew', () => this.enter('create'));
    on('.mpjoingo', () => this.enter('code', input.value.replace(/\D/g, '')));
    input.onkeydown = (e) => {
      if (e.key === 'Enter') this.enter('code', input.value.replace(/\D/g, ''));
    };
    this.mp.list();
    clearInterval(this.poll);
    this.poll = setInterval(() => {
      if (this.el && !this.lobby) this.mp.list();
    }, POLL_MS);
  }

  /** Into a room: the quick start, a new one, or one by its code (typed, or tapped on the list). */
  enter(mode: Mode, code = ''): void {
    if ((mode === 'code' || mode === 'list') && !/^\d{6}$/.test(code)) {
      this.error('nope');
      return;
    }
    this.error('');
    this.wait();
    funnel.event('mp_join', { mode });
    if (mode === 'quick') this.mp.quick();
    else if (mode === 'create') this.mp.create();
    else this.mp.join(code);
  }

  /** The buttons go quiet while the relay answers: a second tap would be `busy`. */
  private wait(on = true): void {
    for (const b of this.el?.querySelectorAll<HTMLButtonElement>('.pbody button') ?? []) b.disabled = on;
  }

  /** The line under the buttons: what the relay refused, with a way to try again when the socket is gone. */
  private error(code: string, retry = false): void {
    const p = this.el?.querySelector<HTMLElement>('.mperr');
    if (!p) return;
    p.hidden = !code;
    p.textContent = code ? endText(code) : '';
    if (!retry) return;
    const b = document.createElement('button');
    b.className = 'shift mpretry';
    const version = code === 'version';
    b.textContent = tl(version ? 'mpRefresh' : 'mpRetry');
    b.onclick = () => {
      if (version) location.reload();
      else this.again();
    };
    p.appendChild(b);
  }

  /** A new connection and the list again (after a lost socket, or out of a room). */
  private again(): void {
    this.mp.dispose();
    this.mp = this.fresh();
    this.browse();
  }

  private status(s: MpStatus): void {
    switch (s.kind) {
      case 'rooms':
        if (!this.el || this.lobby) return;
        if (!this.counted) {
          this.counted = true;
          funnel.event('mp_room', { rooms: s.rooms.length });
        }
        this.rooms(s.rooms.length ? roomsHtml(s.rooms) : roomsHtml([]));
        break;
      case 'lobby':
        this.showLobby(s);
        break;
      case 'racing':
        this.racing();
        break;
      case 'reconnecting':
        this.notes.reconnecting();
        break;
      case 'back':
        this.notes.steady(true);
        break;
      case 'seat': {
        const name = tl('mpRider', { n: String(this.start?.tags[s.seat] ?? 0) });
        if (s.state === 'gone') this.out.add(s.seat);
        if (s.state === 'back') this.out.delete(s.seat);
        const key = s.state === 'off' ? 'mpOff' : s.state === 'back' ? 'mpBack' : 'mpGone';
        this.notes.say(tl(key, { name }), s.state === 'back' ? 'good' : 'info');
        break;
      }
      case 'over':
        if (s.reason === 'desync') {
          this.notes.say(tl('mpDesync'), 'bad');
          this.end(0, 'desync');
        }
        break;
      case 'error':
        // a refusal the socket lives through (src/net/session.ts): said on the page, the buttons back
        if (this.el) {
          this.wait(false);
          this.error(s.code);
        }
        break;
      case 'ended':
        if (this.start) {
          this.notes.ended(s.why);
          this.end(0, s.why);
        } else if (this.el) {
          // before any race: the page stays, says why and offers the way back
          this.wait(false);
          if (this.lobby) this.again();
          this.error(s.why, true);
        }
        break;
      case 'closed':
        this.raceGone();
        break;
    }
  }

  private rooms(html: string): void {
    const box = this.el?.querySelector<HTMLElement>('.mprooms');
    if (!box) return;
    box.innerHTML = html;
    for (const b of box.querySelectorAll<HTMLButtonElement>('.mproom'))
      b.onclick = () => this.enter('list', b.dataset.code ?? '');
  }

  private showLobby(s: LobbyStatus): void {
    const el = this.el;
    if (!el) return;
    const first = !this.lobby;
    this.lobby = s;
    this.lobbyAt = performance.now() + s.startsIn;
    const body = el.querySelector('.pbody') as HTMLElement;
    body.innerHTML = lobbyHtml(s, secsLeft(this.lobbyAt, performance.now()));
    const go = body.querySelector<HTMLButtonElement>('.mpgonow');
    if (go)
      go.onclick = () => {
        go.disabled = true;
        this.mp.go();
      };
    (body.querySelector('.mpleave') as HTMLButtonElement).onclick = () => this.again();
    if (first) {
      clearInterval(this.clock);
      this.clock = setInterval(() => {
        const n = this.el?.querySelector('.mpsecs');
        if (n) n.textContent = String(secsLeft(this.lobbyAt, performance.now()));
      }, 250);
    }
  }

  /** The race is on: the page goes, the arrows and the notices stay with the race. */
  private racing(): void {
    this.closePage();
    const start = this.mp.start;
    if (!start) return;
    this.start = start;
    this.out.clear();
    this.told = false;
    document.body.classList.add('mpon');
    this.edges?.dispose();
    const edges = new Edges(this.host.app, () => this.host.race.world, start);
    this.edges = edges;
    this.mp.onFrame = () => edges.update();
  }

  /** The relay's end and the picture's: the humans' standings, this rider paid, the title card, the page. */
  private results(end: 'finish' | 'cap'): void {
    const start = this.start;
    if (!start) return this.host.home();
    const rows = standings(this.host.race.live, start, this.out);
    const paid = ownPay(rows, this.host.save());
    const place = rows.find((r) => r.me)?.place ?? 0;
    this.end(place, end);
    if (paid > 0) this.host.pay(paid, place);
    this.host.home();
    openResults(this.host.app, rows, paid, end === 'cap', () => openMp(this.host).enter('quick'));
  }

  /** `mp_end`, once a race. */
  private end(place: number, reason: string): void {
    if (this.told || !this.start) return;
    this.told = true;
    funnel.event('mp_end', { place, humans: this.start.humans.length, reason });
  }

  /** The race left the screen (results, a quit from the menu, an end): what drew over it goes. */
  private raceGone(): void {
    if (this.start) this.end(0, 'quit');
    this.start = null;
    document.body.classList.remove('mpon');
    this.edges?.dispose();
    this.edges = null;
  }

  private closePage(): void {
    clearInterval(this.poll);
    clearInterval(this.clock);
    this.el?.remove();
    this.el = null;
    this.lobby = null;
  }

  /** The page's own way out: the room or the list is left, the socket closes. */
  private leave(): void {
    this.closePage();
    this.mp.dispose();
    if (live === this) live = null;
  }

  dispose(): void {
    this.closePage();
    this.mp.dispose();
    this.raceGone();
    this.notes.dispose();
  }
}
