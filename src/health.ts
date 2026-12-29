// §3.3.268: how the session itself is doing, for whatever has to be explained afterwards: the last buttons
// pressed, how long ago the player touched anything, how long the page was out of sight, and the standing facts
// other modules leave in `facts` (is the sound running, was a touch lost, is the canvas gone). It sends nothing
// itself: src/funnel.ts puts it on `session_end`, src/errorReport.ts puts the trail on an error.
//
// A button is named by its id, its last class and its data attribute, never by its text: no words, no names.

type Fact = string | number | boolean;
export type Facts = Record<string, Fact>;

const now = (): number => performance.now();
/** The longest value the collector keeps (server/wire.ts LIMITS.value). */
const MAX = 96;
/** Travel in px past which a press is a swipe or a scroll, not a tap. */
const TAP_PX = 12;
const CONTROL = 'button,a,input,select,label,summary,[role=button],[data-dept]';
const WORD = /^[\w-]{1,16}$/;

/** What screen the player is on (src/funnel.ts sets it). */
export const where = { screen: (): string => '' };
/** Standing facts, as they are now: the module that knows one keeps it up to date. */
export const facts: Facts = {};
export const count = (k: string): number => (facts[k] = (Number(facts[k]) || 0) + 1);

let input = now();
let entered = now();
let taps = 0;
let miss = 0;
/** The page's time out of sight: `hidAt` is when it went, -1 while it is in sight. */
let hid = 0;
let hidAt = typeof document !== 'undefined' && document.hidden ? 0 : -1;

export const hiddenMs = (): number => Math.round(hid + (hidAt >= 0 ? now() - hidAt : 0));
/** Another screen came up. */
export const screenIn = (): void => {
  entered = now();
};

interface Step {
  scr: string;
  name: string;
  n: number;
}
const steps: Step[] = [];

/** What a control is called in the trail. */
export function nameOf(el: Element): string {
  const e = el as HTMLElement & { disabled?: boolean };
  const data = Object.values(e.dataset ?? {}).find((v) => WORD.test(v ?? ''));
  const cls = [...(e.classList ?? [])].filter((c) => WORD.test(c)).pop();
  const name = WORD.test(e.id) ? e.id : `${cls ?? e.tagName.toLowerCase()}${data ? `.${data}` : ''}`;
  return e.disabled ? `${name}!` : name;
}

/** The player tapped `el`: a control goes on the trail, anything else on a menu is a miss. */
export function tapped(el: Element | null): void {
  const scr = where.screen();
  const c = el?.closest?.(CONTROL);
  if (!c) {
    if (scr !== 'race') miss++;
    return;
  }
  taps++;
  const name = nameOf(c);
  const last = steps[steps.length - 1];
  if (last?.scr === scr && last.name === name) last.n++;
  else steps.push({ scr, name, n: 1 });
  if (steps.length > 12) steps.shift();
}

/** The last controls tapped, oldest first, `screen:button>button*3>screen:button`; as many as fit a value. */
export function trail(): string {
  for (let from = 0; from < steps.length; from++) {
    let scr = '';
    const s = steps
      .slice(from)
      .map((t) => {
        const head = t.scr === scr ? '' : `${t.scr}:`;
        scr = t.scr;
        return `${head}${t.name}${t.n > 1 ? `*${t.n}` : ''}`;
      })
      .join('>');
    if (s.length <= MAX) return s;
  }
  return '';
}
/** The trail as a field, when there is one. */
export const trailField = (): Facts => {
  const s = trail();
  return s ? { trail: s } : {};
};

const secs = (ms: number): number => Math.round(ms / 1000);

/** How the session stands now: on `session_end` and `beat`. */
export function standing(): Facts {
  const t = now();
  return {
    idle_s: secs(t - input),
    on_s: secs(t - entered),
    hid_s: secs(hiddenMs()),
    taps,
    miss,
    ...facts,
    ...trailField(),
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
