// §3.3.268: how the session itself is doing, for whatever has to be explained afterwards: the last buttons
// pressed, how long ago the player touched anything, how long the page was out of sight, and the standing facts
// other modules leave in `facts` (is the sound running, was a touch lost, is the canvas gone). It sends nothing
// itself: src/funnel.ts puts it on `session_end`, src/errorReport.ts puts the trail on an error.

type Fact = string | number | boolean;
export type Facts = Record<string, Fact>;

const now = (): number => performance.now();
/** Travel in px past which a press is a swipe or a scroll, not a tap. */
const TAP_PX = 12;

/** What screen the player is on (src/funnel.ts sets it). */
export const where = { screen: (): string => '' };
/** Standing facts, as they are now: the module that knows one keeps it up to date. */
export const facts: Facts = {};
export const count = (k: string): number => (facts[k] = (Number(facts[k]) || 0) + 1);

let input = now();
let entered = now();
/** The page's time out of sight: `hidAt` is when it went, -1 while it is in sight. */
let hid = 0;
let hidAt = typeof document !== 'undefined' && document.hidden ? 0 : -1;

export const hiddenMs = (): number => Math.round(hid + (hidAt >= 0 ? now() - hidAt : 0));
/** Another screen came up. */
export const screenIn = (): void => {
  entered = now();
};

/**
 * What the player taps. The trail itself (src/trail.ts) comes with src/sessionWatch.ts after the first frame, to keep
 * the first screen small; the taps before it wait here, and it takes them over.
 */
export const early: [Element | null, string][] = [];
export const ear = {
  tap: (el: Element | null, scr: string): void => {
    if (early.length < 40) early.push([el, scr]);
  },
  /** The trail as a field, when there is one. */
  trail: (): Facts => ({}),
  /** Controls tapped, and taps on nothing. */
  tally: (): Facts => ({ taps: early.length }),
};
const tapped = (el: Element | null): void => ear.tap(el, where.screen());

const secs = (ms: number): number => Math.round(ms / 1000);

/** How the session stands now: on `session_end` and `beat`. */
export function standing(): Facts {
  const t = now();
  return {
    idle_s: secs(t - input),
    on_s: secs(t - entered),
    hid_s: secs(hiddenMs()),
    ...ear.tally(),
    ...facts,
    ...ear.trail(),
  };
}

if (typeof addEventListener === 'function') {
  const seen = (): void => {
    input = now();
  };
  let at: { el: Element | null; id: number; x: number; y: number } | null = null;
  const o = { capture: true, passive: true };
  addEventListener(
    'pointerdown',
    (e) => {
      seen();
      at = {
        el: e.target as Element | null,
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
      };
    },
    o,
  );
  addEventListener('pointermove', seen, o);
  addEventListener('keydown', seen, o);
  addEventListener(
    'pointerup',
    (e) => {
      seen();
      const a = at;
      at = null;
      if (a?.id === e.pointerId && Math.hypot(e.clientX - a.x, e.clientY - a.y) <= TAP_PX) tapped(a.el);
    },
    o,
  );
  // a control pressed from the keyboard is a click with no pointer behind it
  addEventListener('click', (e) => e.isTrusted && e.detail === 0 && tapped(e.target as Element | null), o);
  addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) hidAt = hidAt < 0 ? now() : hidAt;
      else if (hidAt >= 0) {
        hid += now() - hidAt;
        hidAt = -1;
      }
    },
    true,
  );
}
