import { describe, expect, it, vi } from 'vitest';

// S20 (§3.3.147): the `event_points` board exists on Playgama now. The event page carries a button to it,
// in an event week and between them, only where the platform has a board; and the score is sent.

const host = vi.hoisted(() => ({ board: 'in_game' as string }));
vi.mock('../platform', async (orig) => ({
  ...(await orig<typeof import('../platform')>()),
  boardType: () => host.board,
  canSignIn: () => false,
}));

const { eventHtml } = await import('./eventPage');
const { parseSave } = await import('../meta');
const { eventOf } = await import('../events');
const { weekOf } = await import('../weekly');
const { EVENT_BOARD } = await import('../eventBoard');
const { BOARDS } = await import('../platform');

const DAY = 86_400_000;
const e = eventOf(weekOf(20_801 * DAY));
const during = e.from * DAY + 1000;
const between = (e.to + 1) * DAY + 1000;

describe("the events' board", () => {
  it('is on, and among the boards a new name resends', () => {
    expect(EVENT_BOARD).toBe(true);
    expect(BOARDS).toContain('event_points');
  });

  it('has a button on the event page, in an event and between events', () => {
    host.board = 'in_game';
    const s = parseSave(null);
    s.races = 40;
    expect(eventHtml(s, during)).toContain('evboardgo');
    expect(eventHtml(s, between)).toContain('evboardgo');
  });

  it('has no button where the platform has no board', () => {
    host.board = 'not_available';
    const s = parseSave(null);
    s.races = 40;
    expect(eventHtml(s, during)).not.toContain('evboardgo');
  });
});
