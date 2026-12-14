// The cup race's bill and the fold under it (S09, out of results.ts). With the details closed the card
// shows the prize, the two lines that paid the most besides it and the totals (src/bill.ts picks them);
// the details hold the whole bill (achievements too: a beat the player leaves before is not lost), the show
// purse's lines, the feud, the cup table and the day.

import { icon } from './icons';
import { GRUDGE_BONUS } from '../sim/config';
import { BREAK_AT } from '../feud';
import type { DailyOutcome } from '../daily';
import { OPEN_AT } from '../opens';
import { t, ord, money, type Key } from '../i18n';
import { tl } from '../i18n/late';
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

/** The closed bill: the prize, the biggest lines, the totals. */
export function billHtml(res: RaceResult): string {
  const purse = res.show > 0 ? row(tl('showCash'), money(res.show), 'total purse') : '';
  return `<div class="rows">${billRows(res, highlights(billLines(res)))}${purse}</div>`;
}

/** The whole bill, line by line, for the details; the achievements, paid on top, under the total. */
function fullBill(res: RaceResult): string {
  const ach = res.ach.map((a) => row(`${icon('star')} ${t(`a_${a.id}` as Key)}`, `+${money(a.pay)}`, 'good')).join('');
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
  const e = res.league.end;
  if (out.broken && out.vs !== null) return tl('brokenCard', { name: name(out.vs) });
  if (out.fresh !== null) return `${tl('newNem')} ${name(out.fresh)}`;
  if (e?.champion) return tl('champion', { n: e.bonus });
  if (e?.promoted) return tl('promoted', { o: ord(e.rank) });
  if (e) return tl('cupRank', { o: ord(e.rank) });
  return '';
}

/** The race's background -- the whole bill, cup, challenges, feud, grudges -- one tap away under the pay. */
export function more(res: RaceResult, d: DailyOutcome, n: number): string {
  const body =
    fullBill(res) +
    feudCard(res) +
    leagueHtml(res.league) +
    (n >= NEW.daily ? dailyHtml(d.rows, d.done, d.done.length ? d.cash / d.done.length : 0) : '') +
    (res.grudges.length
      ? `<div class="grudges">${tl('holding')} <b>${res.grudges.join(', ')}</b><br><small>${tl('grudgeTip', { n: GRUDGE_BONUS })}</small></div>`
      : '');
  const news = newsLine(res);
  return `<details class="more"><summary><span>${tl('details')}</span>${news ? `<em>${news}</em>` : ''}</summary>${body}</details>`;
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

/** The cup table after this race (the top 3 and the player), and how the cup ended if it did. */
/**
 * T10 (§3.3.126): the cup in the right half of a wide results card, under where to go next -- the races
 * of the run as pips, then the same table and goal line the details hold (which hide theirs there, so it
 * is never told twice). Narrower screens have no room beside the buttons and keep it in the details.
 */
export function goalHtml(l: League): string {
  const pips = Array.from(
    { length: l.races },
    (_, i) => `<i class="${i < l.race ? 'done' : ''}${i === l.race - 1 ? ' now' : ''}"></i>`,
  ).join('');
  return `<div class="goalcol">${leagueHtml(l, `<div class="goalpips">${pips}</div>`)}</div>`;
}

function leagueHtml(l: League, pips = ''): string {
  const rows = l.table
    .filter((r) => r.rank <= 3 || r.me)
    .map(
      (r) =>
        `<div class="st ${r.me ? `me${l.plate ? ' plate' : ''}${l.frame ? ` fr fr-${l.frame}` : ''}` : ''} ${r.rank <= 3 ? 'up' : ''}"><span>${r.rank}. ${r.name}</span><b>${r.pts}</b></div>`,
    )
    .join('');
  const e = l.end;
  const bonus = e?.bonus ? ` +${money(e.bonus)}` : '';
  // the last division promotes nobody, so "top 3 go up" would be a lie there: say what it really takes
  const head = e
    ? e.onGate
      ? `<div class="cupend win">${tl('through', { o: ord(e.rank), n: e.bonus })}</div>`
      : e.champion
        ? `<div class="cupend win">${tl('champion', { n: e.bonus })}</div>`
        : e.promoted
          ? `<div class="cupend win">${tl('promoted', { o: ord(e.rank) })}${bonus}</div>`
          : `<div class="cupend">${tl('cupRank', { o: ord(e.rank) })}${bonus} · ${tl(e.last ? (e.gateNext ? 'topAgain' : 'topWin') : 'top3')}</div>`
    : '';
  // after the second-to-last race, say what is coming: the finale scores double (career.ts FINALE_PTS)
  // and, while it runs, the one thing the next race is for: the points to the places that go up (3.3.59)
  const fin = !e && l.race === l.races - 1 ? `${tl('final')} · ${t('x2pts')}` : '';
  const goal = [fin, l.goal].filter(Boolean).join(' · ');
  const next = goal ? `<div class="cupend">${goal}</div>` : '';
  return `<div class="cup"><div class="cuphead">${tl('cupHead', { div: l.div })} · ${e ? tl('final') : tl('raceN', { n: l.race, m: l.races })}</div>${pips}${head}${rows}${next}</div>`;
}
