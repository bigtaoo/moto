// The smoke test dealt out to several machines (§3.3.278, `scripts/smoke.mjs --part 2/6`). CI has no graphics card, so
// its CPU draws every frame and the runs one after the other took it an hour; each run loads the game afresh with a
// save of its own, so they need not wait for each other. Every machine works the same deal out for itself from the
// names in runs.mjs: a new run is in somebody's hand without a line here (parts.test.ts).

/** Minutes a run takes on CI (the mean of three CI runs, 12-29 to 12-31). Only the balance hangs on these. */
const MINUTES = {
  dare: 13,
  fresh: 9,
  veteran: 8.4,
  blocked: 7.6,
  online: 4.7,
  back: 4.4,
  news: 2.8,
  saveFail: 2.7,
  screens: 2.6,
  event: 2.3,
  store: 1.4,
  offline: 1.4,
  shop: 1.3,
  portrait: 1.1,
};
/** A run nobody has timed yet. */
const UNTIMED = 4;

const cost = (name) => MINUTES[name] ?? UNTIMED;

/** `names` in `n` hands: the longest first, each to the hand with the least in it. A hand keeps the order of `names`. */
export function deal(names, n) {
  const hands = Array.from({ length: n }, () => ({ sum: 0, names: [] }));
  for (const name of [...names].sort((a, b) => cost(b) - cost(a))) {
    const least = hands.reduce((a, b) => (b.sum < a.sum ? b : a));
    least.names.push(name);
    least.sum += cost(name);
  }
  return hands.map((h) => names.filter((name) => h.names.includes(name)));
}

/** The runs of part `k` of `n`, from "k/n"; null if that is not a part there is. */
export function part(names, asked) {
  const [, k, n] = (/^(\d+)\/(\d+)$/.exec(asked) ?? []).map(Number);
  if (!(k >= 1 && k <= n && n <= names.length)) return null;
  return deal(names, n)[k - 1];
}
