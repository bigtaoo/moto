// Every room on the relay (T15, docs/多人帧同步方案.md §1.0): the lobbies still filling, the races in
// progress, and which room each socket is in. Ported from daydayup's server/src/RoomManager.ts without
// its matchmaker, tickets and settlement. Rooms live in memory only: a deploy ends every race, which is
// fine for a lobby that holds a room for 30 s and a race that lasts four minutes.
//
// Versions: each socket says which SIM_VERSION its game runs when it opens (`/ws?v=`). A room plays the
// version of whoever made it; the list and quick start only offer rooms of your own version, and joining
// or resuming one of another version by its code is refused. The relay never runs the sim, so it does
// not care which version is current -- an old tab and a new one simply never meet.
import { randomInt } from 'node:crypto';
import { Lobby, type Peer, say } from './lobby.ts';
import { MatchRoom } from './matchRoom.ts';
import type { Clock } from './mpClock.ts';
import {
  BATCH_MS,
  type ClientMsg,
  type ErrorCode,
  FRAMES_PER_BATCH,
  GRACE_MS,
  HASH_EVERY,
  LOBBY_MS,
  type Look,
  MAX_TICKS,
} from './mpProtocol.ts';

export interface RoomOptions {
  clock: Clock;
  lobbyMs?: number;
  batchMs?: number;
  graceMs?: number;
  hashEvery?: number;
  maxTicks?: number;
  /** Lobbies and races together; past this `create` and quick start say `rooms`. */
  maxRooms?: number;
}

type Place = { lobby: Lobby } | { match: MatchRoom; seat: number };

export class RoomManager {
  private readonly lobbies = new Map<string, Lobby>();
  private readonly matches = new Map<string, MatchRoom>();
  private readonly where = new Map<Peer, Place>();
  private readonly o: Required<RoomOptions>;

  constructor(options: RoomOptions) {
    this.o = {
      lobbyMs: LOBBY_MS,
      batchMs: BATCH_MS,
      graceMs: GRACE_MS,
      hashEvery: HASH_EVERY,
      maxTicks: MAX_TICKS,
      maxRooms: 200,
      ...options,
    };
  }

  /** For /stats-style counting and the tests. */
  get counts(): { lobbies: number; races: number; sockets: number } {
    return { lobbies: this.lobbies.size, races: this.matches.size, sockets: this.where.size };
  }

  lobby(code: string): Lobby | undefined {
    return this.lobbies.get(code);
  }

  match(code: string): MatchRoom | undefined {
    return this.matches.get(code);
  }

  handle(peer: Peer, msg: ClientMsg): void {
    const place = this.where.get(peer);
    switch (msg.type) {
      case 'list':
        peer.send(say({ type: 'rooms', rooms: this.open(peer.v).map((l) => l.info()) }));
        return;
      case 'quick': {
        if (place) return this.refuse(peer, 'busy');
        // The fullest open room of your version; of equals, the one that opens soonest.
        const best = this.open(peer.v).sort((a, b) => b.members.length - a.members.length)[0];
        if (best) this.sit(peer, best, msg.look);
        else this.create(peer, msg.look);
        return;
      }
      case 'create':
        if (place) return this.refuse(peer, 'busy');
        this.create(peer, msg.look);
        return;
      case 'join': {
        if (place) return this.refuse(peer, 'busy');
        const lobby = this.lobbies.get(msg.code);
        if (!lobby) return this.refuse(peer, this.matches.has(msg.code) ? 'started' : 'nope');
        if (lobby.v !== peer.v) return this.refuse(peer, 'version');
        if (lobby.full) return this.refuse(peer, 'full');
        this.sit(peer, lobby, msg.look);
        return;
      }
      case 'go':
        if (!place || !('lobby' in place)) return;
        if (!place.lobby.isHost(peer)) return this.refuse(peer, 'host');
        this.launch(place.lobby);
        return;
      case 'leave':
        this.part(peer, true);
        return;
      case 'resume':
        this.resume(peer, msg.code, msg.key, msg.last);
        return;
      case 'in':
        if (place && 'match' in place) place.match.input(place.seat, msg.tx, msg.steer, msg.bits);
        return;
      case 'hash':
        if (place && 'match' in place) place.match.hash(place.seat, msg.tick, msg.h);
        return;
      case 'done':
        if (place && 'match' in place) place.match.done(place.seat, msg.tick, msg.h);
        return;
    }
  }

  /** The socket closed. In a lobby that is leaving it; in a race it starts the seat's grace. */
  disconnect(peer: Peer): void {
    this.part(peer, false);
  }

  /** Shutting down: every race stops, every lobby closes, nothing is sent. */
  close(): void {
    for (const lobby of this.lobbies.values()) lobby.stop();
    this.lobbies.clear();
    for (const match of [...this.matches.values()]) match.stop();
    this.where.clear();
  }

  private open(v: number): Lobby[] {
    return [...this.lobbies.values()].filter((l) => l.v === v && !l.full);
  }

  private refuse(peer: Peer, code: ErrorCode): void {
    peer.send(say({ type: 'error', code }));
  }

  private create(peer: Peer, look?: Look): void {
    if (this.lobbies.size + this.matches.size >= this.o.maxRooms) return this.refuse(peer, 'rooms');
    let code = this.newCode();
    while (this.lobbies.has(code) || this.matches.has(code)) code = this.newCode();
    const lobby = new Lobby(code, peer.v, this.o.clock, this.o.lobbyMs, (l) => this.launch(l));
    this.lobbies.set(code, lobby);
    this.sit(peer, lobby, look);
  }

  private newCode(): string {
    return String(randomInt(0, 1_000_000)).padStart(6, '0');
  }

  private sit(peer: Peer, lobby: Lobby, look?: Look): void {
    this.where.set(peer, { lobby });
    if (lobby.add(peer, look ?? null)) this.launch(lobby);
  }

  /** Open a lobby: the people in it get seats 0.., the AI the rest, and the race starts. */
  private launch(lobby: Lobby): void {
    if (this.lobbies.get(lobby.code) !== lobby) return;
    lobby.stop();
    this.lobbies.delete(lobby.code);
    if (lobby.members.length === 0) return;
    const { batchMs, hashEvery, graceMs, maxTicks } = this.o;
    const match = new MatchRoom(
      lobby.code,
      lobby.v,
      lobby.members,
      this.o.clock,
      { batchMs, fpb: FRAMES_PER_BATCH, hashEvery, graceMs, maxTicks },
      (m) => this.ended(m),
    );
    this.matches.set(match.code, match);
    for (const [seat, m] of lobby.members.entries()) this.where.set(m.peer, { match, seat });
    match.start();
  }

  private ended(match: MatchRoom): void {
    if (this.matches.get(match.code) === match) this.matches.delete(match.code);
    for (const [peer, place] of this.where) if ('match' in place && place.match === match) this.where.delete(peer);
  }

  private part(peer: Peer, onPurpose: boolean): void {
    const place = this.where.get(peer);
    if (!place) return;
    this.where.delete(peer);
    if ('lobby' in place) {
      if (place.lobby.remove(peer)) this.lobbies.delete(place.lobby.code);
    } else if (onPurpose) place.match.leave(place.seat);
    else place.match.drop(place.seat);
  }

  private resume(peer: Peer, code: string, key: string, last: number): void {
    const now = this.where.get(peer);
    const match = this.matches.get(code);
    if (now && !('match' in now && now.match === match)) return this.refuse(peer, 'busy');
    if (!match) return this.refuse(peer, this.lobbies.has(code) ? 'nope' : 'gone');
    if (match.v !== peer.v) return this.refuse(peer, 'version');
    const got = match.resume(peer, key);
    if (typeof got === 'string') return this.refuse(peer, got);
    this.where.set(peer, { match, seat: got.seat });
    if (got.old && got.old !== peer) {
      // The old socket of that seat (a tab that never noticed it was gone): it no longer drives anything.
      this.where.delete(got.old);
      got.old.close(4001);
    }
    match.resync(got.seat, last, !got.old);
  }
}
