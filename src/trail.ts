// §3.3.268: the last controls the player tapped, for `session_end`, `beat` and an error (part of src/sessionWatch.ts,
// a lazy chunk; src/health.ts hears the taps and keeps the ones from before this was in).
//
// A button is named by its id, its last class and its data attribute, never by its text: no words, no names.

import { ear, early, type Facts } from './health';

/** The longest value the collector keeps (server/wire.ts LIMITS.value). */
const MAX = 96;
const CONTROL = 'button,a,input,select,label,summary,[role=button],[data-dept]';
const WORD = /^[\w-]{1,16}$/;

let taps = 0;
let miss = 0;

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
export function tapped(el: Element | null, scr: string): void {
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
/** Take the taps over from src/health.ts, the ones that waited first. */
export function hearTaps(): void {
  ear.tap = tapped;
  ear.tally = () => ({ taps, miss });
  ear.trail = (): Facts => {
    const s = trail();
    return s ? { trail: s } : {};
  };
  for (const [el, scr] of early.splice(0)) tapped(el, scr);
}
