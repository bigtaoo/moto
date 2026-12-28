// §3.3.257: a client of one version against the server of the other, over real sockets on this machine. The old
// client is r65 as built; what it sends is what a player's browser sends.

import { sleep } from '../smoke/browser.mjs';
import { SHOWN } from '../smoke/checks.mjs';
import { NEW, OLD } from './tab.mjs';
import { R65 } from './versions.mjs';
import { unkept } from './server.mjs';

const AWAY = `!(${SHOWN('#title')}) && !(${SHOWN('#results')}) && !document.querySelector('.overlay.subpage')`;
const CODE = /[FD][0-9A-Z]+-[0-9A-Z]{2}-[0-9A-Z]+/;

/** A race a player started from the card by `doors`, to its results. `query`: a short one, or the whole road. */
async function ride(tab, build, how, name, doors, query = 'len=500') {
  const { c } = tab;
  await tab.open(build, query, how);
  if (!(await tab.title())) return (c.mark(`${name}: the title`, false), false);
  for (const at of doors) {
    await c.until(`!!document.querySelector(${JSON.stringify(at)})`); // a page behind a button is a chunk to fetch
    if (!(await c.press(`${name}: ${at}`, at))) return false;
    await tab.beats(10);
  }
  if (!(await c.until(AWAY, { n: 30, tries: 200 }))) return (c.mark(`${name}: the start`, false), false);
  const there = await tab.results();
  c.mark(`${name}: to its results`, there);
  for (let i = 0; i < 6; i++) await tab.beats(20), await sleep(40);
  return there;
}

/** Leave the page, as closing the tab does: what it still has in hand goes out on a beacon. */
async function leave(tab) {
  await tab.blank();
  await sleep(700);
}

const FREE = ['#titleinfo .freego', '.overlay.subpage .pick'];
const DAILY = ['#titleinfo .dailygo', '.overlay.subpage .dracego'];
const refusals = (heard, path) => heard.filter((r) => r.path === path && r.status >= 400);
/** The page's errors since `from`. The live server has no answer at three addresses, and no cross-origin header to
 *  say so with: what the browser writes of those is no fault of the page's. */
const wrong = (tab, from, srv, ours) =>
  tab.errors
    .slice(from)
    .filter((e) => ours || !['config', 'iap', 'forget'].some((p) => e.includes(`${srv.url}/${p}'`)));
const list = (rows) => rows.map((r) => `${r.how} ${r.path} ${r.status}`).join(', ');

/** r65 against `srv`: its events, and one whole daily run's ghost (a short one is no run of the day's road). */
export async function oldClient(tab, srv, store, how = {}) {
  const { c } = tab;
  const n = `${(how.from ?? R65).name} to the new server`;
  const to = { ...how, collector: srv.url };
  await tab.restore(store);
  await ride(tab, OLD, to, `${n}, free race`, FREE);
  const code = (
    await tab.evaluate(
      `(() => { const b = document.querySelector('#results .dareme'); if (b) b.click(); return (document.querySelector('#results .dareout') || {}).textContent || ''; })()`,
    )
  ).match(CODE)?.[0];
  await leave(tab);
  await ride(tab, OLD, to, `${n}, the daily`, DAILY, '');
  await leave(tab);
  const posts = srv.heard.filter((r) => r.path === '/c');
  c.mark(
    `${n}: its events are taken`,
    posts.length > 0 && !refusals(srv.heard, '/c').length,
    list(refusals(srv.heard, '/c')),
  );
  const lost = unkept(srv.heard, srv.kept());
  c.mark(`${n}: and written down as they were`, !lost.length, lost.slice(0, 6).join('; '));
  c.mark(`${n}: no page error`, !tab.errors.length, tab.errors.join(' | ').slice(0, 300));
  const ghosts = srv.heard.filter((r) => r.path.startsWith('/g'));
  c.mark(
    `${n}: no server error`,
    !srv.heard.some((r) => r.status >= 500),
    `the ghosts: ${list(ghosts)}`, // sent from one SIM_VERSION to another: noted, not judged (D3)
  );
  return {
    code,
    events: posts.length,
    ghosts: ghosts.map((r) => [r.how, r.path, r.status]),
    ghost: ghosts.find((r) => r.how === 'POST')?.body,
  };
}

/** The new client against `srv`, the server that is live today or its own. `ours`: it is its own. */
export async function newClient(tab, srv, store, ours, how = {}) {
  const { c } = tab;
  const n = `new to ${ours ? 'its own' : 'the old'} server`;
  const to = { ...how, collector: srv.url };
  const since = tab.errors.length;
  await tab.restore(store);
  await tab.open(NEW, 'len=500', to);
  c.mark(`${n}: the title`, await tab.title());
  for (let i = 0; i < 20; i++) await tab.beats(12), await sleep(50);
  // the remote switches: whatever the answer was, everything is on
  c.mark(
    `${n}: the switches were asked for`,
    srv.heard.some((r) => r.path === '/config' && r.status === (ours ? 200 : 404)),
    list(srv.heard),
  );
  const before = (await tab.save()).cash;
  await c.press(`${n}: the store`, '#titleinfo .storego');
  await c.until(`!!document.querySelector('.store .buy[data-p="cash_pack_small"]')`);
  await c.press(`${n}: a cash pack`, '.store .buy[data-p="cash_pack_small"]');
  let save = null;
  for (let i = 0; i < 100 && !(save && save.cash > before); i++)
    await tab.beats(6), await sleep(60), (save = await tab.save());
  c.mark(`${n}: the pack is given`, save.cash > before, `${before} -> ${save.cash}`);
  const owed = save.mon.toCheck?.length ?? 0;
  const asked = srv.heard.filter((r) => r.path === '/iap').map((r) => r.status);
  c.mark(`${n}: and owed a check`, owed === 1, `${owed}, asked ${asked}`);
  const paid = save.cash;
  await tab.open(NEW, 'len=500', to);
  await tab.title();
  for (let i = 0; i < 20; i++) await tab.beats(12), await sleep(50);
  save = await tab.save();
  c.mark(`${n}: not given twice`, save.cash === paid, `${paid} -> ${save.cash}`);
  const bad = wrong(tab, since, srv, ours);
  c.mark(`${n}: no page error`, !bad.length, bad.join(' | ').slice(0, 300));
  // an error of the page's own making, to see what the server keeps of the report
  const from = tab.errors.length;
  // (called through a few functions: a stack too long for the live server's one length for every field)
  const deep = (i) =>
    i ? `(function aLongEnoughName${i}() { ${deep(i - 1)} })()` : `throw new Error('upgrade check')`;
  await tab.evaluate(`void setTimeout(() => { ${deep(6)} }, 0)`);
  for (let i = 0; i < 10; i++) await tab.beats(12), await sleep(60);
  await leave(tab);
  tab.errors.splice(from);
  const kept = srv.kept().flatMap((b) => b.evs);
  c.mark(`${n}: its events are taken`, !refusals(srv.heard, '/c').length, list(refusals(srv.heard, '/c')));
  c.mark(
    `${n}: the error report is kept`,
    kept.some((e) => e.e === 'error_report' && e.d?.kind === 'js_error'),
  );
  const stacks = kept.filter((e) => e.e === 'error_stack').map((e) => typeof e.d?.stack);
  const lost = unkept(srv.heard, srv.kept());
  c.mark(
    `${n}: what is kept is what was sent${ours ? '' : ', but for the stack'}`,
    ours
      ? !lost.length && stacks[0] === 'string'
      : lost.every((x) => x.startsWith('error_stack.stack')) && stacks[0] === 'undefined',
    `${stacks} ${lost.slice(0, 6).join('; ')}`,
  );
  return { asked, owed: save.mon.toCheck, heard: srv.heard.map((r) => `${r.how} ${r.path} ${r.status}`), lost };
}

/** A friend's code from one version in the other: the card comes up, or nothing does; never an error. */
export async function code(tab, build, payload, store, how = {}) {
  await tab.restore(store);
  const from = tab.errors.length;
  await tab.open(build, `len=500&payload=${payload}`, how);
  const there = await tab.title();
  for (let i = 0; i < 40; i++) await tab.beats(4), await sleep(50);
  const says = await tab.evaluate(`(document.querySelector('.overlay.subpage .dareout') || {}).textContent || ''`);
  tab.c.mark(
    `a code (${payload}) in the ${build} one: no error`,
    there && tab.errors.length === from,
    tab.errors.slice(from).join(' | '),
  );
  return says;
}

/** "Delete my records", on the data page: the new server takes it down and the player gets a new id; the old one has
 *  no such address, and the page must say so and leave the id alone. */
export async function forget(tab, srv, store, ours, how = {}) {
  const { c } = tab;
  const n = `new to ${ours ? 'its own' : 'the old'} server, delete my records`;
  await tab.restore(store);
  const since = tab.errors.length;
  await tab.open(NEW, 'len=500', { ...how, collector: srv.url });
  await tab.title();
  for (let i = 0; i < 10; i++) await tab.beats(12), await sleep(40);
  const before = (await tab.save()).uid;
  await c.press(`${n}: the settings`, '#titleinfo .optsgo');
  for (const at of ['[data-a="more"]', '[data-m="about"]', '.aboutpage [data-go="data"]']) {
    await c.until(`!!document.querySelector(${JSON.stringify(at)})`);
    await c.press(`${n}: ${at}`, at);
  }
  await c.until(`!!document.querySelector('[data-go="records"]')`);
  await c.press(`${n}: the button`, '[data-go="records"]');
  await tab.beats(60);
  const said = `(document.querySelector('[data-say="records"]') || {}).textContent || ''`;
  const was = await tab.evaluate(said);
  await c.press(`${n}: sure`, '[data-go="records"]');
  for (let i = 0; i < 60 && (await tab.evaluate(said)) === was; i++) await tab.beats(6), await sleep(50);
  const [says, after] = [await tab.evaluate(said), (await tab.save()).uid];
  const status = srv.heard.filter((r) => r.path === '/forget').map((r) => r.status);
  c.mark(`${n}: answered`, says !== was, `${says} (${status})`);
  c.mark(`${n}: ${ours ? 'a new id' : 'the id stays'}`, (after !== before) === ours, `${before} -> ${after}`);
  const bad = wrong(tab, since, srv, ours);
  c.mark(`${n}: no page error`, !bad.length, bad.join(' | ').slice(0, 300));
  return { status, says };
}

/** A day's best run sent to the ghost board as the game sends one (src/netGhost.ts), by a bot of either version. The
 *  client in these checks rides with its hands off, scores nothing, and so sends none. Its own version's server keeps
 *  it; the other's cannot replay it, and has to say so without a server error (D3: noted, and no more than that). */
export async function ghost(c, name, g, srv, own) {
  const r = await fetch(`${srv.url}/g`, {
    method: 'POST',
    body: JSON.stringify({ uid: 'upgradecheck', g }),
    headers: { 'content-type': 'text/plain' },
  });
  const said = `v${g.v}, score ${g.s}: ${r.status} ${(await r.text()).trim()}`;
  c.mark(`${name}: ${own ? 'kept' : 'turned down, and no more'}`, own ? r.status === 201 : r.status < 500, said);
}
