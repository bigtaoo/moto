// §3.3.257: what changed between two reads of a save, field by field, and which of it is meant to.

/** Every leaf that differs: `path` with what it was and what it is (undefined: not there). */
export function diff(a, b, path = '') {
  if (Object.is(a, b)) return [];
  const isObj = (v) => typeof v === 'object' && v !== null;
  if (!isObj(a) || !isObj(b) || Array.isArray(a) !== Array.isArray(b)) return [{ path, was: a, is: b }];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) =>
    diff(a[k], b[k], path ? `${path}.${k}` : k),
  );
}

/** What any launch of either build may change: when it was, and how many there have been. */
export const LAUNCH = /^(at|clock|clockLeft|sessions|streak(\..*)?|tmr(\..*)?|firstDay)$/;

/** What the step from v6 to v7 changes, and nothing else: the version, the lab's own record, the list of doors kept open. */
export const STEP = /^(v|lab(\..*)?|open(\..*)?)$/;

/** The same save with its lists in one order and no zeros after a count: what is owned and won is a set to the game,
 *  and the runs by ride (`prof.rode`) are as many as the version has rides. */
export function tidy(save) {
  if (!save) return save;
  const s = structuredClone(save);
  for (const k of ['garage', 'paint', 'hat']) s[k]?.owned?.sort((x, y) => x - y);
  s.ach?.sort();
  s.open?.sort();
  while (s.prof?.rode?.length && !s.prof.rode.at(-1)) s.prof.rode.pop();
  return s;
}

/** The differences between two saves no rule in `ok` covers. */
export const beyond = (a, b, ...ok) => diff(tidy(a), tidy(b)).filter((d) => !ok.some((re) => re.test(d.path)));

export const say = (list) =>
  list.map((d) => `${d.path}: ${JSON.stringify(d.was)} -> ${JSON.stringify(d.is)}`.slice(0, 160)).join('; ');
