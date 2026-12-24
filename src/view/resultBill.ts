// The cup race's bill and the fold under it (S09, out of results.ts). U03 (§3.3.151): the fold's handle is the
// race's money plate -- what it paid, counting up, the prize and the line that paid the most besides it --
// and the fold holds the rest: the race time, the whole bill (achievements too: a beat the player leaves
// before is not lost), the pit's lines, the show purse, the feud, the cup table, the day, the wallet, the
// security shift and the way to the menu. The cup's progress is a route sign of its own beside it.

import { icon } from './icons';
import { GRUDGE_BONUS } from '../sim/config';
import { BREAK_AT } from '../feud';
import type { DailyOutcome } from '../daily';
import { OPEN_AT } from '../opens';
import { t, ord, money } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import { billLines, highlights, type BillLine } from '../bill';
import { dailyHtml, row } from './resultBits';
import type { League, RaceResult } from './results';

/**
 * From which race's results each part of the card shows (a new player's first results stay short).
 * 3.3.72: the rewarded ad that doubles the pay joins them. It was the first button a new player met after
 * their first race, sitting above the one that starts the second -- and 14 of 126 of them never started it.
 */
export const NEW = { daily: OPEN_AT.daily, home: 2, double: 2 };

/** One line of the bill, as a row. */
function lineRow(res: RaceResult, l: BillLine): string {
  const good = l.pay > 0 ? 'good' : '';
  switch (l.key) {
    case 'prize':
      return row(
        t('prize', { o: ord(res.place) }) +
          (res.mutator ? ` · ${tl('mutRow', { name: t(`mut_${res.mutator}`) })} ×1.25` : ''),
        money(l.pay),
      );
    case 'kos':
      return row(t('kos', { n: res.kos }), money(l.pay));
    case 'shoves':
      return row(t('shoves', { n: res.shoves }), money(l.pay), good);
    case 'grudgeKos':
      return row(tl('grudgeKos', { n: res.grudgeKos }), money(l.pay), good);
    case 'fines':
      return row(tl('fines'), money(l.pay), 'bad');
    case 'bounty':
      return row(tl('bounty'), money(l.pay), good);
    case 'adBonus':
      return row(tl('adBonus'), money(l.pay), good);
    case 'firstWin':
      return row(tl('firstWin'), `+${money(l.pay)}`, good);
  }
}

/** The race's total; its number counts up the first time the card shows (results.ts). */
const earnedRow = (res: RaceResult) => row(t('earned'), money(res.earned), 'total earned');

/** `lines` as rows around the race's total: the first win of the day is paid on top of it, so it goes under. */
function billRows(res: RaceResult, lines: BillLine[], extra = ''): string {
  const race = lines.filter((l) => l.key !== 'firstWin');
  const first = lines.find((l) => l.key === 'firstWin');
  return (
    race.map((l) => lineRow(res, l)).join('') +
    extra +
    earnedRow(res) +
    pitRows(res) +
    (first ? lineRow(res, first) : '')
  );
}

/** What the pit's services and deal did this race (S13), under the total: paid back on top of it, not into it. */
const pitRows = (res: RaceResult) =>
  (res.pit?.lines ?? [])
    .map((l) => row(l.label, l.cash ? `+${money(l.cash)}` : '', l.cash ? 'good pit' : 'pit'))
    .join('');

/** The whole bill, line by line, for the details; the achievements, paid on top, under the total. */
function fullBill(res: RaceResult): string {
  const ach = res.ach
    .map((a) => row(`${icon('star')} ${tl(`a_${a.id}` as LateKey)}`, `+${money(a.pay)}`, 'good'))
    .join('');
  return `<div class="rows">${billRows(res, billLines(res), feudRows(res))}${ach}</div>${showRows(res)}`;
}

export function againLabel(l: League): string {
  const e = l.end;
  if (!e) return tl('nextRace');
  if (e.nextTier) return tl('onSeason', { s: l.season });
  if (e.promoted) return tl('onTo', { d: l.next });
  if (e.champion) return tl('onTo', { d: l.next });
  return tl('retry', { d: l.next });
}

/**
 * The one line of news out of everything the fold hides, so a closed fold never swallows the big moment.
 * 3.3.66: the cup table, the day's challenges and the feud came to 302 px of a 898 px card on an 812 px
 * phone, pushing the garage and the main menu off the bottom with nothing to say they were there.
 */
function newsLine(res: RaceResult): string {
  const { out, name } = res.feud;
  if (out.broken && out.vs !== null) return tl('brokenCard', { name: name(out.vs) });
  if (out.fresh !== null) return `${tl('newNem')} ${name(out.fresh)}`;
  // 3.3.170: how the cup ended is on the blue route sign right under this (routeHtml); said here too it was
  // the same words twice, and this copy cut short in portrait
  return '';
}

/** The race's background -- the whole bill, cup, challenges, feud, grudges, and `extra` on top -- one tap on
 *  the money plate away. The plate's figure counts up (resultsScreen.ts); its two lines are the prize and the
 *  biggest earner after it; its foot is the news the fold holds, or the word for the fold. */
export function more(res: RaceResult, d: DailyOutcome, n: number, extra: string): string {
  const two = highlights(
    billLines(res).filter((l) => l.key !== 'firstWin'),
    1,
  )
    .map((l) => lineRow(res, l))
    .join('');
  const body =
    extra +
    fullBill(res) +
    feudCard(res) +
    leagueHtml(res.league) +
    (n >= NEW.daily ? dailyHtml(d.rows, d.done, d.done.length ? d.cash / d.done.length : 0) : '') +
    (res.grudges.length
      ? `<div class="grudges">${tl('holding')} <b>${res.grudges.join(', ')}</b><br><small>${tl('grudgeTip', { n: GRUDGE_BONUS })}</small></div>`
      : '');
  return `<details class="more"><summary class="earn"><span>${t('earned')}</span><b>${money(res.earned)}</b>${two}<em>${newsLine(res) || tl('details')}</em></summary><div class="body">${body}</div></details>`;
}

/**
 * The show purse (3.3.79): the five rows the crowd paid for, under a total of their own, below the race's.
 * They used to sit inside the race's rows and add into its total; they buy paint and hats now, and nothing
 * else, so they are counted where that money actually goes. The block is only there when it earned
 * something -- a clean, quiet race says nothing about a purse it did not pay into.
 */
function showRows(res: RaceResult): string {
  if (res.show <= 0) return '';
  const f = res.flair;
  return `<div class="cuphead">${tl('showHead')}</div>
    <div class="rows">
      ${f.near ? row(tl('nearMisses', { n: f.near }), money(f.nearPay), 'good') : ''}
      ${f.chainPay ? row(tl('koChains', { n: f.best }), money(f.chainPay), 'good') : ''}
      ${f.bowls ? row(tl('bowlRow', { n: f.bowls }), money(f.bowlPay), 'good') : ''}
      ${f.taunts ? row(tl('tauntRow', { n: f.taunts }), money(f.tauntPay), 'good') : ''}
      ${f.bossPay ? row(`${icon('star')} ${tl('bossRow')}`, money(f.bossPay), 'good') : ''}
      ${row(tl('showCash'), money(res.show), 'total')}
    </div>`;
}

/** The feud's news this race, the bounty left to the bill's own line. */
function feudRows(res: RaceResult): string {
  const o = res.feud.out;
  if (o.vs === null) return '';
  const name = res.feud.name(o.vs);
  let html = '';
  if (o.revenge) html += row(tl('revengeRow', { name, n: o.revenge }), '', 'good');
  if (o.ahead) html += row(tl('beatHome', { name }), '', 'good');
  if (o.beaten && !o.broken) html += row(t('beaten', { name }), `${res.feud.nemesis?.paid ?? 0}/${BREAK_AT}`, 'good');
  if (o.broken) html += row(t('broken', { name }), '', 'good');
  return html;
}

/** A new nemesis, or one just broken: the big news of the race. */
function feudCard(res: RaceResult): string {
  const { out, nemesis, name } = res.feud;
  if (out.broken && out.vs !== null)
    return `<div class="nemres win">${icon('skull')} ${tl('brokenCard', { name: name(out.vs) })}</div>`;
  if (out.fresh !== null)
    return `<div class="nemres">${icon('skull')} ${tl('newNem')} <b>${name(out.fresh)}</b><small>${tl('newNemTip', { n: BREAK_AT })}</small></div>`;
  if (nemesis)
    return `<div class="nemres small">${icon('skull')} ${t('nem')} <b>${name(nemesis.id)}</b> · ${t('nemBeaten', { p: nemesis.paid, n: BREAK_AT })}<small>${tl('nemTip')}</small></div>`;
  return '';
}

/** How the cup ended, or what the next race is for (the finale scores double: career.ts FINALE_PTS; and,
 *  while it runs, the points to the places that go up, 3.3.59). */
function cupLine(l: League): [string, boolean] {
  const e = l.end;
  const bonus = e?.bonus ? ` +${money(e.bonus)}` : '';
  // the last division promotes nobody, so "top 3 go up" would be a lie there: say what it really takes
  if (e?.onGate) return [tl('through', { o: ord(e.rank), n: e.bonus }), true];
  if (e?.champion) return [tl('champion', { n: e.bonus }), true];
  if (e?.promoted) return [tl('promoted', { o: ord(e.rank) }) + bonus, true];
  if (e)
    return [
      `${tl('cupRank', { o: ord(e.rank) })}${bonus} · ${tl(e.last ? (e.gateNext ? 'topAgain' : 'topWin') : 'top3')}`,
      false,
    ];
  const fin = l.races > 1 && l.race === l.races - 1 ? `${tl('final')} · ${t('x2pts')}` : '';
  return [[fin, l.goal].filter(Boolean).join(' · '), false];
}

// G10: an exam or a skipped cup is one race: "race 1/1" says nothing, and the finale's double points are not so
const cupName = (l: League) =>
  l.races === 1
    ? l.div
    : `${tl('cupHead', { div: l.div })} · ${l.end ? tl('final') : tl('raceN', { n: l.race, m: l.races })}`;

/**
 * U03: the cup as a blue route sign -- a stop for every race (run: ticked; this one: lit; to come: empty) to a
 * flag at the end, and the cup's one line under it. The table is in the fold.
 */
export function routeHtml(l: League): string {
  const stops = Array.from(
    { length: l.races > 1 ? l.races : 0 },
    (_, i) => `<i class="${i < l.race - 1 ? 'done' : i < l.race ? 'now' : ''}"></i>`,
  ).join('');
  const [line, win] = cupLine(l);
  return `<div class="route${win ? ' win' : ''}"><b>${cupName(l)}</b>${stops ? `<p>${stops}${icon('flag')}</p>` : ''}${line ? `<small>${line}</small>` : ''}</div>`;
}

/** The cup table after this race (the top 3 and the player), and how the cup ended if it did. */
function leagueHtml(l: League): string {
  const rows = l.table
    .filter((r) => r.rank <= 3 || r.me)
    .map(
      (r) =>
        `<div class="st ${r.me ? `me${l.plate ? ' plate' : ''}${l.frame ? ` fr fr-${l.frame}` : ''}` : ''} ${r.rank <= 3 ? 'up' : ''}"><span>${r.rank}. ${r.name}</span><b>${r.pts}</b></div>`,
    )
    .join('');
  const [line, win] = cupLine(l);
  const cl = (s: string) => `<div class="cupend${win ? ' win' : ''}">${s}</div>`;
  return `<div class="cup"><div class="cuphead">${cupName(l)}</div>${l.end ? cl(line) : ''}${rows}${!l.end && line ? cl(line) : ''}</div>`;
}
