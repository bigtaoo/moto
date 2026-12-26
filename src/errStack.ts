// P14: the stack of something thrown, fit to send, and its sending. A chunk of its own, fetched when something has
// been thrown: the report itself (src/errorReport.ts) is out by then, and `error_stack` follows it with the same
// kind and n. Only our own collector gets it, not the host's analytics.
//
// A stack begins with the error's message and names whole addresses, so nothing of it goes through as it stands. Each
// line is read as a frame, and of a frame only a function's name, a script's file name, the line and the column are
// kept. A line that does not read as a frame is left out. server/wire.ts holds the result to the same shape.

import { collect } from './collect';

const FRAMES = 8;
/** server/wire.ts LIMITS.stack; the test holds the two together. */
const MAX = 600;

/** What the engines write: `at f (url:1:2)` and `at url:1:2` (V8), `f@url:1:2` (Firefox, Safari). */
const V8 = /^\s*at (?:(.*) \()?(.+):(\d{1,7}):(\d{1,7})\)?$/;
const GECKO = /^([^@]*)@(.+):(\d{1,7}):(\d{1,7})$/;
/** Our scripts and an extension's; a page's own address may hold a game's or a player's id and is a `?`. */
const SCRIPT = /^[\w.-]{1,48}\.m?[jt]s$/;
const NAME = /^[\w$.]{1,32}$/;

function frame(line: string): string | null {
  const m = V8.exec(line) ?? GECKO.exec(line);
  if (!m) return null;
  const file =
    m[2]
      .replace(/[?#].*$/, '')
      .split(/[\\/]/)
      .pop() ?? '';
  // `async f`, `new F`, `F.m [as x]`, `Object.<anonymous>`, Firefox's `f/<`
  const fn = (m[1] ?? '').replace(/^(?:async |new )+/, '').replace(/ \[as .*$|[./]?<.*$/g, '');
  return `${NAME.test(fn) ? `${fn} ` : ''}${SCRIPT.test(file) ? file : '?'}:${m[3]}:${m[4]}`;
}

/** The top frames, `f file:1:2 < g file:3:4`, or '' when nothing in it reads as one. */
export function cleanStack(thrown: unknown): string {
  if (!(thrown instanceof Error) || typeof thrown.stack !== 'string') return '';
  // V8 puts `Name: message` first, and a line of the message could read as a frame. The other two do not, and there a
  // short message may turn up inside a frame, so it is only taken off behind a name.
  const { stack, message } = thrown;
  const at = message ? stack.indexOf(message) : -1;
  const head = at > 0 && /^[^\n@]*: $/.test(stack.slice(0, at));
  const lines = (head ? stack.slice(at + message.length) : stack).split('\n');
  let out = '';
  let n = 0;
  for (const line of lines) {
    const f = line.length < 1000 ? frame(line) : null;
    if (!f) continue;
    const next = out ? `${out} < ${f}` : f;
    if (++n > FRAMES || next.length > MAX) break;
    out = next;
  }
  return out;
}

/** Send the stack that goes with report `n` of `kind`. */
export function sendStack(kind: string, n: number, thrown: unknown): void {
  const stack = cleanStack(thrown);
  if (stack) collect('error_stack', { kind, n, stack });
}
