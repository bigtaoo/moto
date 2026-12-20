// T17 (§3.3.142): the multiplayer page's markup -- the rooms to pick from and the lobby once in one. Plain
// functions of what the relay said; src/net/mpPage.ts draws them and wires their buttons.

import type { RoomInfo } from '../../server/mpProtocol';
import type { MpStatus } from './mp';
import { icon } from '../view/icons';
import { tl } from '../i18n/late';

export type LobbyStatus = Extract<MpStatus, { kind: 'lobby' }>;

/** Seats in a race: what the relay fills with the AI past the humans. */
export const SEATS = 8;
/** The relay opens a room on its own this long after it was made (server/config.ts lobbyMs). */
export const LOBBY_S = 30;

/** A room's code in two halves, easier to read out to a friend. */
export const codeText = (code: string): string => (code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code);

/** The rooms page: the quick start, the code, a new room, and the list (filled by `roomsHtml`). */
export function browseHtml(): string {
  return `<p class="ptip">${tl('mpHow')}</p>
    <button class="primary mpquick">${icon('play')} ${tl('mpQuick')}</button>
    <div class="mpjoin">
      <input class="mpcode" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off"
        placeholder="${tl('mpCode')}" aria-label="${tl('mpCode')}">
      <button class="shift mpjoingo">${tl('mpJoin')}</button>
      <button class="shift mpnew">${tl('mpCreate')}</button>
    </div>
    <p class="mperr" hidden></p>
    <h3 class="mph">${tl('mpRooms')}</h3>
    <div class="mprooms"><p class="ptip">${tl('mpConnecting')}</p></div>`;
}

/** The open rooms, each a button that joins it; or the line that says there are none. */
export function roomsHtml(rooms: readonly RoomInfo[]): string {
  if (!rooms.length) return `<p class="ptip mpnone">${tl('mpNoRooms')}</p>`;
  return rooms
    .map(
      (r) => `<button class="mproom" data-code="${r.code}">
        <b>${codeText(r.code)}</b><span>${tl('mpRiders', { n: r.humans })}</span>
        <small>${tl('mpStartsIn', { n: Math.ceil(r.startsIn / 1000) })}</small></button>`,
    )
    .join('');
}

/** Seconds left on a lobby whose start is `at` (performance.now()), never past the relay's own wait. */
export const secsLeft = (at: number, now: number): number =>
  Math.max(0, Math.min(LOBBY_S, Math.ceil((at - now) / 1000)));

/** A member's name on the lobby's list: this client's "You", the others their handle. */
const who = (tag: number, you: number): string => (tag === you ? tl('mpYou') : tl('mpRider', { n: String(tag) }));

/** The lobby: its code, the clock, who is in and how many seats the AI takes, and the host's start. */
export function lobbyHtml(s: LobbyStatus, secs: number): string {
  // U07b (§3.3.159): every seat a cell -- a human's name, or the AI where nobody sits
  let people = '';
  for (let i = 0; i < SEATS; i++) {
    const tag = s.tags[i];
    people +=
      tag === undefined
        ? `<li class="ai">${tl('mpAiSeat')}</li>`
        : `<li${tag === s.you ? ' class="me"' : ''}>${icon('user')}<b>${who(tag, s.you)}</b>${i ? '' : `<small>${tl('mpHost')}</small>`}</li>`;
  }
  const start = s.host
    ? `<button class="primary mpgonow">${icon('play')} ${tl('mpGoNow')}</button>`
    : `<p class="ptip">${tl('mpWaitHost')}</p>`;
  return `<div class="mplobby">
    <div class="mproomcode"><small>${tl('mpCode')}</small><b>${codeText(s.code)}</b></div>
    <p class="ptip">${tl('mpShare')}</p>
    <p class="mpclock">${tl('mpStartsIn', { n: `<b class="mpsecs">${secs}</b>` })}</p>
    <ul class="mppeople">${people}</ul>
    ${start}
    <button class="shift mpleave">${icon('left')} ${tl('mpLeave')}</button>
  </div>`;
}
