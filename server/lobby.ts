// A room that has not opened yet (T15, docs/多人帧同步方案.md §1.0). People sit down in the order they
// came; the first one is the host and may open it early. It opens on its own `lobbyMs` after it was
// made, or at once when the eighth person sits down. Who is in it is a list of anonymous four-digit
// tags, never a name: the relay keeps no names and no addresses.
import { randomInt } from 'node:crypto';
import type { Cancel, Clock } from './mpClock.ts';
import { type Look, type RoomInfo, SEATS, type ServerMsg } from './mpProtocol.ts';

/** One open socket, as the rooms see it. */
export interface Peer {
  /** The SIM_VERSION the socket opened with. */
  readonly v: number;
  send(text: string): void;
  close(code: number): void;
}

export const say = (msg: ServerMsg): string => JSON.stringify(msg);

export interface Member {
  peer: Peer;
  tag: number;
  /** §3.3.144: what this person rides in, if their game sent it. */
  look: Look | null;
}

export class Lobby {
  readonly code: string;
  readonly v: number;
  readonly members: Member[] = [];
  private readonly clock: Clock;
  private readonly opensAt: number;
  private cancel: Cancel;

  /** `open` is called once: by the timer, by the eighth person or by the host. */
  constructor(code: string, v: number, clock: Clock, lobbyMs: number, open: (lobby: Lobby) => void) {
    this.code = code;
    this.v = v;
    this.clock = clock;
    this.opensAt = clock.now() + lobbyMs;
    this.cancel = clock.after(lobbyMs, () => open(this));
  }

  get full(): boolean {
    return this.members.length >= SEATS;
  }

  info(): RoomInfo {
    return { code: this.code, humans: this.members.length, startsIn: this.startsIn() };
  }

  /** Sit one more person down and tell everybody. Returns true when the room is now full. */
  add(peer: Peer, look: Look | null = null): boolean {
    let tag = randomInt(1000, 10000);
    while (this.members.some((m) => m.tag === tag)) tag = randomInt(1000, 10000);
    this.members.push({ peer, tag, look });
    this.tell();
    return this.full;
  }

  /** Take someone out; the next in line becomes host. Returns true when nobody is left. */
  remove(peer: Peer): boolean {
    const i = this.members.findIndex((m) => m.peer === peer);
    if (i >= 0) this.members.splice(i, 1);
    if (this.members.length === 0) {
      this.stop();
      return true;
    }
    this.tell();
    return false;
  }

  isHost(peer: Peer): boolean {
    return this.members[0]?.peer === peer;
  }

  /** The timer will not fire: the room opened another way, or emptied. */
  stop(): void {
    this.cancel();
    this.cancel = () => {};
  }

  private startsIn(): number {
    return Math.max(0, Math.round(this.opensAt - this.clock.now()));
  }

  private tell(): void {
    const tags = this.members.map((m) => m.tag);
    const startsIn = this.startsIn();
    for (const [i, m] of this.members.entries()) {
      m.peer.send(say({ type: 'lobby', code: this.code, you: m.tag, host: i === 0, tags, startsIn }));
    }
  }
}
