// The ten questions of docs/养成系统方案.md §3.4, asked of finished lives (G00). A check needs some departments
// to mean anything: with those not built it does not run, so a wave is judged on what is in it (question 10).

import { CLASS_NAMES, PER_HOUR, type State } from './model';
import { classRows, longestWalls, walls } from './rows';

export interface Lives {
  /** 15 minutes, one hour and three hours a day, 1,800 races each. */
  short: State;
  hour: State;
  long: State;
  /** The one-hour player at 300 hours. */
  endless: State;
  /** The one-hour player again and again, each with other luck: what is judged on an average. */
  many: State[];
}

export interface Verdict {
  id: number;
  name: string;
  ok: boolean;
  /** What was found, one line. */
  found: string[];
}

interface Check {
  id: number;
  name: string;
  needs: string[];
  run(l: Lives): { ok: boolean; found: string[] };
}

const h = (races: number): string => (races / PER_HOUR).toFixed(1);
/** The seven lines that go by the hour (§3.3). */
const BY_THE_HOUR = [
  '星级（卡）',
  '装备（普通当量）',
  '强化（级）',
  '研究（数据）',
  '特训（点）',
  '耐撞塔（层）',
  '拉力（级）',
];

/** Longest stretch, in full races, between two runs that answer yes. */
function longest(s: State, yes: (i: number) => boolean, from = 0): { gap: number; at: number } {
  let last = from;
  let worst = { gap: 0, at: from };
  s.book.log.forEach((e, i) => {
    if (e.at <= from || !yes(i)) return;
    if (e.at - last > worst.gap) worst = { gap: e.at - last, at: last };
    last = e.at;
  });
  return worst;
}

/** The save's size at the end: the departments' own books, plus what the model keeps as one number. */
export function saveSize(s: State): number {
  const books = JSON.stringify(Object.fromEntries(Object.entries(s.at).filter(([k]) => k !== 'ladder'))).length;
  const kept = SAVE.today + (s.has.has('gear') ? SAVE.gear : 0) + (s.has.has('tower') ? SAVE.stars : 0);
  return books + kept;
}
/** Bytes: the save of today with its lists full; 46 pieces of gear with four lines each; three stars on 200 floors. */
const SAVE = { today: 6000, gear: 46 * 110, stars: 400 };

export const CHECKS: readonly Check[] = [
  {
    id: 1,
    name: '第 1,800 场时，按小时走的七条线都没到头',
    needs: ['mods', 'gear', 'research', 'train', 'tower', 'rally'],
    run({ hour }) {
      const shot = hour.book.shots.find((x) => x.at >= 1800) ?? hour.book.shots[hour.book.shots.length - 1];
      const lines = shot.lines.filter((l) => BY_THE_HOUR.includes(l.name));
      return {
        ok: lines.every((l) => l.done < l.of),
        found: lines.map((l) => `${l.name} ${Math.round((100 * l.done) / l.of)}%`),
      };
    },
  },
  {
    id: 2,
    name: '任何连续 6 场里有买得起的战力，也有一份奖励',
    // The licence as well: it is what opens research past the third layer, and those three are bought out by about
    // race 90. Without it the answer is only ever "the first wave has run out" (§3.3.187). And the second wave's
    // own things to buy: with the licence and without them the rides and the layers run out by Legend, and the
    // answer is 41 races; the market alone brings it down to 4 to 15 (§3.3.191).
    needs: ['box', 'mods', 'research', 'sponsor', 'licence', 'gear', 'market', 'train'],
    run(l) {
      const found: string[] = [];
      let ok = true;
      for (const s of [l.short, l.hour, l.long]) {
        const p = longest(s, (i) => s.book.log[i].power);
        const g = longest(s, (i) => s.book.log[i].gifts > 0);
        ok &&= p.gap <= 6 && g.gap <= 6;
        found.push(
          `${s.who.name}：战力最长隔 ${p.gap.toFixed(1)} 场（第 ${p.at.toFixed(0)} 场起），奖励 ${g.gap.toFixed(1)} 场`,
        );
      }
      return { ok, found };
    },
  },
  {
    id: 3,
    name: '新东西：前 12 场每场一样，30 小时前每小时一样，100 小时前每 3 小时一样',
    needs: ['licence', 'gear', 'rally', 'tower', 'league', 'rides', 'roads'],
    run({ hour }) {
      const at = [...new Set(hour.book.news.map((n) => n.at))].sort((a, b) => a - b);
      const early = Array.from({ length: 12 }, (_, i) => i + 1).filter((r) => !at.some((x) => x > r - 1 && x <= r));
      let ok = !early.length;
      const found = [early.length ? `前 12 场里第 ${early.join('、')} 场没有新东西` : '前 12 场每场都有'];
      for (const [from, to, most] of [
        [12, 30 * PER_HOUR, PER_HOUR],
        [30 * PER_HOUR, 1800, 3 * PER_HOUR],
      ]) {
        const xs = [from, ...at.filter((x) => x > from && x < to), to];
        const gaps = xs.slice(1).map((x, i) => ({ gap: x - xs[i], at: xs[i] }));
        const bad = gaps.filter((g) => g.gap > most);
        const worst = gaps.reduce((a, b) => (b.gap > a.gap ? b : a));
        ok &&= !bad.length;
        found.push(`${h(from)}–${h(to)} 小时最长隔 ${h(worst.gap)} 小时（${h(worst.at)} 起），超标 ${bad.length} 处`);
      }
      return { ok, found };
    },
  },
  {
    id: 4,
    name: '花钱口合计至少 50 场的收入，最便宜的一个不超过 6 场',
    needs: ['mods', 'research', 'gear'],
    run({ hour }) {
      const log = hour.book.log;
      let thin = { races: Number.POSITIVE_INFINITY, at: 0 };
      let dear = { races: 0, at: 0 };
      for (let i = 20; i < log.length; i++) {
        let pay = 0;
        for (let k = i - 20; k < i; k++) pay += log[k].pay / 20;
        if (log[i].left / pay < thin.races) thin = { races: log[i].left / pay, at: log[i].at };
        if (Number.isFinite(log[i].cheapest) && log[i].cheapest / pay > dear.races)
          dear = { races: log[i].cheapest / pay, at: log[i].at };
      }
      return {
        ok: thin.races >= 50 && dear.races <= 6,
        found: [
          `合计最少 ${thin.races.toFixed(0)} 场（${h(thin.at)} 小时，只算有尽头的），最便宜的最贵时 ${dear.races.toFixed(1)} 场（${h(dear.at)} 小时）`,
        ],
      };
    },
  },
  {
    id: 5,
    name: '每天 15 分钟的玩家 30 天后在 C 档，没有被墙卡过 3 天',
    needs: ['licence', 'gear', 'research', 'mods'],
    run({ short }) {
      const by = 30 * short.who.perDay;
      const c = short.book.reached[1] ?? Number.POSITIVE_INFINITY;
      const w = walls(short).filter((x) => x.at <= by);
      const worst = Math.max(0, ...w.map((x) => x.wait)) / short.who.perDay;
      return {
        ok: c <= by && worst <= 3,
        found: [
          `第 ${c.toFixed(0)} 场（${(c / short.who.perDay).toFixed(1)} 天）到 C 档，最长一堵墙 ${worst.toFixed(1)} 天`,
        ],
      };
    },
  },
  {
    id: 6,
    name: '300 小时的存档不超过 64 kB',
    needs: [],
    run({ endless }) {
      const n = saveSize(endless);
      return { ok: n <= 64 * 1024, found: [`约 ${(n / 1024).toFixed(1)} kB`] };
    },
  },
  {
    id: 7,
    name: '每档花钱口是收入的 100–125%，档末战力比 0.95–1.15',
    needs: ['mods', 'research', 'gear', 'licence'],
    run({ many }) {
      const rows = classRows(many).filter((r) => r.lives);
      return {
        ok: rows.every((r) => r.share >= 0.995 && r.share <= 1.255 && r.ratio >= 0.95 && r.ratio <= 1.15),
        found: rows.map(
          (r) => `${CLASS_NAMES[r.cls]}：花钱口 ${(r.share * 100).toFixed(1)}%，档末 ${r.ratio.toFixed(2)}`,
        ),
      };
    },
  },
  {
    id: 8,
    name: 'B 档起，下一个杯最多等 2 小时就打得动',
    needs: ['licence', 'gear', 'research', 'mods'],
    run({ hour, many }) {
      const w = walls(hour).filter((x) => x.cls >= 2);
      const long = longestWalls(many).sort((a, b) => a - b);
      const worst = w.reduce((a, b) => (b.wait > a.wait ? b : a), { wait: 0, at: 0, cls: 0 });
      return {
        ok: worst.wait <= 2 * PER_HOUR,
        found: [
          `最长等 ${h(worst.wait)} 小时（${h(worst.at)} 小时，${CLASS_NAMES[worst.cls]} 档），超标 ${w.filter((x) => x.wait > 36).length} 处`,
          `${many.length} 个种子各自最长的一堵：中间 ${h(long[many.length >> 1] * PER_HOUR)}，最长 ${h(long[many.length - 1] * PER_HOUR)} 小时，${long.filter((x) => x > 2).length} 个超过 2 小时`,
        ],
      };
    },
  },
  {
    id: 9,
    name: '任何只打 2 场的会话都领到一样东西',
    needs: ['archive', 'box', 'sponsor'],
    run({ short }) {
      const log = short.book.log;
      const idle = log.findIndex((_, i) => i >= 12);
      let bare = 0;
      let dry = 0;
      for (let i = 0; i + 1 < log.length; i++) {
        if (log[i].gifts + log[i + 1].gifts) continue;
        dry++;
        if (i < idle) bare++;
      }
      return {
        ok: !bare,
        found: [
          `挂机收入开放前空手的 ${bare} 处；开放后不算挂机收入时 ${Math.round((100 * dry) / log.length)}% 的两场没有别的`,
        ],
      };
    },
  },
];

/** `skipped` are not judged, but answered all the same: a wall that is there while a department is shut is a wall (R11). */
export function judge(l: Lives, has: ReadonlySet<string>): { asked: Verdict[]; skipped: Verdict[] } {
  const asked: Verdict[] = [];
  const skipped: Verdict[] = [];
  for (const c of CHECKS)
    (c.needs.some((n) => !has.has(n)) ? skipped : asked).push({ id: c.id, name: c.name, ...c.run(l) });
  return { asked, skipped };
}
