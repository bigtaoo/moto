// What an error report may say about the error (S01): its message, cut short, and where it was thrown -- the
// stack's first frame as `function file:line:col`. Both are cut to fit our collector's 96-character values
// (server/wire.ts LIMITS.value) and go out without anything a page address or a message could carry about
// the player: a URL keeps its file name only (no host, path, query or hash), an e-mail address is blanked.

const MSG = 80;
const AT = 90;

/** A URL down to its file name. */
const fileOf = (u: string): string =>
  u
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '')
    .split('/')
    .pop() || '?';
const URL_RE = /\b(?:https?|blob|file|data|[a-z-]+-extension):\/{0,2}[^\s)'"<>]+/g;

/** Text with its URLs cut to file names, e-mail addresses blanked and its whitespace folded. */
export function redact(text: string): string {
  return text
    .replace(URL_RE, (u) => (u.startsWith('data:') ? 'data:' : fileOf(u)))
    .replace(/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, '<email>')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first frame of a stack (V8's `at f (url:1:2)` or Firefox and Safari's `f@url:1:2`), as `f file:1:2`. */
export function firstFrame(stack: string | undefined): string | undefined {
  if (!stack) return undefined;
  for (const raw of stack.split('\n')) {
    const line = raw.trim();
    const m = /([^\s()@]+?):(\d+):(\d+)\)?$/.exec(line);
    if (!m) continue;
    const fn = (/^at\s+(?:async\s+)?([^\s(]+)\s+\(/.exec(line) ?? /^([^@\s]+)@/.exec(line))?.[1];
    return `${fn ? `${fn.slice(0, 32)} ` : ''}${fileOf(m[1])}:${m[2]}:${m[3]}`.slice(0, AT);
  }
  return undefined;
}

/** What is read of an ErrorEvent. */
export type Heard = Pick<ErrorEvent, 'message' | 'filename' | 'lineno' | 'colno'>;

/**
 * The report's `msg` and `at` for something thrown. `ev` is the ErrorEvent, when there is one: its message, and
 * its file and line, used when the thing thrown carries no stack.
 */
export function errInfo(thrown: unknown, ev?: Heard): { msg: string; at?: string } {
  const e = thrown instanceof Error ? thrown : null;
  const text = ev?.message || e?.message || (typeof thrown === 'string' ? thrown : '') || e?.name || typeof thrown;
  const msg = redact(text).slice(0, MSG);
  const at =
    firstFrame(e?.stack) ?? (ev?.filename ? `${fileOf(ev.filename)}:${ev.lineno}:${ev.colno}`.slice(0, AT) : undefined);
  return { msg, ...(at && { at }) };
}
