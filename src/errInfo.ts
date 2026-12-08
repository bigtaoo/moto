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
const URL_RE = /\b(?:https?|blob|file|data|chrome-extension|moz-extension|safari-web-extension):\/{0,2}[^\s)'"<>]+/g;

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
  for (const line of stack.split('\n')) {
    const m = /((?:[a-z-]+:\/\/)?[^\s()@]*?):(\d+):(\d+)\)?\s*$/i.exec(line.trim());
    if (!m || !m[1]) continue;
    const fn = /^at\s+(?:async\s+)?([^\s(]+)\s+\(/.exec(line.trim())?.[1] ?? /^([^@\s]+)@/.exec(line.trim())?.[1];
    return `${fn ? `${fn.slice(0, 32)} ` : ''}${fileOf(m[1])}:${m[2]}:${m[3]}`.slice(0, AT);
  }
  return undefined;
}

/**
 * The report's `msg` and `at` for something thrown. `message` is the event's own, when there is one (an
 * ErrorEvent's); `where` is the event's file and line, used when the thing thrown carries no stack.
 */
export function errInfo(
  thrown: unknown,
  message?: string,
  where?: { file?: string; line?: number; col?: number },
): { msg: string; at?: string } {
  const e = thrown instanceof Error ? thrown : null;
  const text = message || e?.message || (typeof thrown === 'string' ? thrown : '') || e?.name || typeof thrown;
  const msg = redact(text).slice(0, MSG);
  const at =
    firstFrame(e?.stack) ??
    (where?.file ? `${fileOf(where.file)}:${where.line ?? 0}:${where.col ?? 0}`.slice(0, AT) : undefined);
  return at ? { msg, at } : { msg };
}
