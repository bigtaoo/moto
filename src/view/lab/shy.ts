// R11 (§3.3.196): names too long for a tile, and where their language lets them break. The browser has no
// dictionary for most of the game's languages, and without one it breaks a word anywhere and says nothing.
// scripts/ui_audit/depts.mjs (`split`) and looks.mjs (`over`) find the next one. An upright bar here is a soft hyphen on the page.

const LONG = (
  'Team|kollege Einkaufs|wagen Schwimm|nudel Krankenhaus|bett Quietsch|hammer Compa|gno Compa|ñero Coéqui|pier ' +
  'Напар|ник Газоно|косилка Испыта|тельные Limetten|rausch Trauben|brause Anfänger|wiese ' +
  'Schildkröten|panzer Werks|einstellung Mitternachts|glut'
).split(' ');

/** `name` as a tile writes it: a hyphen where the line ends, nothing where it fits. */
export function shy(name: string): string {
  let out = name;
  for (const w of LONG) out = out.replace(w.replace('|', ''), w.replace('|', '\u00ad'));
  return out;
}
