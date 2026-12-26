// The newcomers' report (P03): who came for the first time, how far they got, who came back, and what is raced in
// each class. Who is left out is decided here and nowhere else, and is printed every time. scripts/telemetry-report.ts
// is the command; the reading of a session is scripts/telemetry-read.ts. The report itself is in the user's language,
// as Markdown, and carries no ids unless asked, so that it can go into a round's log as it is.
import type { Hosted } from './telemetry-facts.ts';
import { began, byPlayer } from './telemetry-players.ts';
import { STEPS, dur, facts, median, names, secs, type Session } from './telemetry-read.ts';
import type { WireEvent } from '../server/wire.ts';

const DAY = 86_400_000;
const dayNo = (s: Session): number => Math.floor(began(s) / DAY);
export const dayName = (n: number): string => new Date(n * DAY).toISOString().slice(0, 10);

// ---- how sure ----------------------------------------------------------------------------------

/** The 95% interval of k out of n (Wilson), as shares of one. */
export function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 1];
  const z = 1.96;
  const p = k / n;
  const mid = p + (z * z) / (2 * n);
  const half = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  const over = 1 + (z * z) / n;
  return [Math.max(0, (mid - half) / over), Math.min(1, (mid + half) / over)];
}
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const share = (k: number, n: number): string => (n ? pct(k / n) : '-');
const range = (k: number, n: number): string => {
  const [a, b] = wilson(k, n);
  return n ? `${Math.round(a * 100)}–${pct(b)}` : '-';
};

/** The sentence the report opens with: what this many people can and cannot show. */
export function margin(n: number): string {
  if (!n) return '**这批数据里没有新玩家，什么都看不出来。**';
  const half = Math.round(n / 2);
  const fifth = Math.round(n / 5);
  // two groups of n told apart four times out of five
  const apart = Math.min(100, Math.round(100 * 2.8 * Math.sqrt(0.5 / n)));
  return (
    `**这批有 ${n} 个新玩家。** 读出来是 ${share(half, n)} 的比例，真实值大概在 ${range(half, n)}；` +
    `读出来是 ${share(fifth, n)} 的，大概在 ${range(fifth, n)}（95% 区间）。` +
    `拿两批各 ${n} 人对比，要差约 ${apart} 个百分点才分得开，差得更少不能当成有变化。`
  );
}

/** What the data-check skill calls it: three alike are a lead, half of them a finding. */
const weight = (k: number, n: number): string => (k >= 3 && k * 2 >= n ? '结论' : k >= 3 ? '线索' : '');

// ---- who is left out ---------------------------------------------------------------------------

const tapped = (s: Session): boolean => names(s).has('first_input');
const last = (s: Session, e: string): WireEvent | undefined => s.evs.filter((x) => x.e === e).slice(-1)[0];
const open = (s: Session): number => Math.max(dur(s), Number(last(s, 'session_end')?.d?.sec ?? 0));
const rode = (s: Session): number => {
  const clocks = { play_30s: 30, play_60s: 60, play_180s: 180, play_600s: 600 };
  const heard = Object.entries(clocks).map(([e, n]) => (names(s).has(e) ? n : 0));
  return Math.max(Number(last(s, 'session_end')?.d?.played ?? 0), ...heard);
};
const finished = (s: Session): number =>
  s.evs.filter((x) => x.e === 'progression_completed' || (x.e === 'progression_failed' && x.d?.reason !== 'abandon'))
    .length;

/** A page left open: ten minutes and more of it, under two of them racing, and not one race finished. */
export const IDLE = { open: 600, rode: 120 } as const;
export const idle = (s: Session): boolean => open(s) >= IDLE.open && rode(s) < IDLE.rode && !finished(s);

/**
 * WebGL drawn on the CPU. No event says so; but the picture's tier starts at 0 on such a machine and on no other
 * (`startTier` in src/view/quality.ts: a phone at 3, a computer at 5), and a new save has no setting of its own.
 * A real machine that fell to 0 later on is not one: the first tier heard is the one that counts.
 */
export const software = (s: Session): boolean => s.evs.find((e) => typeof e.d?.gfx === 'number')?.d?.gfx === 0;

/** Our own: any host but Playgama's own page (its sandbox, its QA tool, `mock` = no host at all), an unbuilt game,
 *  or a player on the list this computer keeps (scripts/telemetry-report.ts). */
export const ours = (s: Hosted, list: ReadonlySet<string>): boolean =>
  (s.host !== undefined && s.host !== 'playgama') || s.v === 'dev' || list.has(s.uid ?? '');

export interface Player {
  all: Hosted[];
  /** The first session somebody was there for: the first one tapped in, and not left standing. */
  first: Hosted;
  fresh: boolean;
}
export const RULES = [
  ['ours', '自己和 QA 的', '不在 Playgama 正式页面上（沙盒、QA 工具、没有平台的 `mock`）、`dev` 包、本机名单里的'],
  ['software', '软件渲染的', '一进来画质就是 0 档（事件里没有显卡名字，这条是推断：只有软件渲染从 0 档起步）'],
  ['untouched', '没点过屏幕的', '来过的每一次都没有 `first_input`'],
  ['idle', '长时间没进度的', `页面开着 ${IDLE.open / 60} 分钟以上，骑了不到 ${IDLE.rode / 60} 分钟，一场都没跑完`],
] as const;
export type Rule = (typeof RULES)[number][0];

export interface Sorted {
  kept: Player[];
  out: Record<Rule, Player[]>;
  /** Sessions that left before a save was read: nobody can say whose they were. */
  unread: Hosted[];
}

/** Every player into one pile: the first rule that fits, or kept. */
export function sort(all: Hosted[], list: ReadonlySet<string> = new Set()): Sorted {
  const read = (s: Session): boolean => 'new_player' in facts(s);
  const unread = all.filter((s) => !read(s));
  const got: Sorted = { kept: [], out: { ours: [], software: [], untouched: [], idle: [] }, unread };
  for (const ss of byPlayer(all.filter(read)) as Hosted[][]) {
    const touched = ss.filter(tapped);
    const real = touched.find((s) => !idle(s));
    const p: Player = { all: ss, first: real ?? touched[0] ?? ss[0], fresh: facts(ss[0]).new_player === true };
    if (ss.some((s) => ours(s, list))) got.out.ours.push(p);
    else if (software(ss[0])) got.out.software.push(p);
    else if (!touched.length) got.out.untouched.push(p);
    else if (!real) got.out.idle.push(p);
    else got.kept.push(p);
  }
  return got;
}

// ---- the opening -------------------------------------------------------------------------------

/** The steps nearly everybody takes in this order, so that what each loses can be told; the rest of `STEPS` are
 *  printed between them. */
const CHAIN = [
  'first input',
  'race 1 start',
  '30s racing',
  'race 1 done',
  'race 2 start',
  '3min racing',
  '10min racing',
];
const ZH: Record<string, string> = {
  'first input': '点过屏幕',
  'race 1 start': '第 1 场开跑',
  steered: '会转向了',
  slapped: '挥过巴掌',
  'landed a hit': '打中过人',
  '30s racing': '骑满 30 秒',
  'race 1 done': '第 1 场跑完',
  'race 2 start': '第 2 场开跑',
  '60s racing': '骑满 60 秒',
  '3min racing': '骑满 3 分钟',
  '10min racing': '骑满 10 分钟',
};
const chain = CHAIN.map((label) => STEPS.find((s) => s.label === label)).filter((s) => !!s);

/** The last step of the chain a session got to, as an index into it. */
export const reach = (s: Session): number => chain.reduce((n, step, i) => (step.reached(s) ? i : n), 0);

function funnel(ps: Player[]): string[] {
  const n = ps.length;
  const rows: { label: string; k: number; gone?: number; from: number; mid: string }[] = [];
  let prev = n;
  for (const { label, reached } of STEPS) {
    if (label === 'first frame') continue;
    const on = CHAIN.includes(label);
    // a player seen at a later step has been through this one, whether or not its event arrived
    const k = ps.filter((p) => reached(p.first) || (on && reach(p.first) >= CHAIN.indexOf(label))).length;
    const times = ps.map((p) => reached(p.first)?.s).filter((x) => x !== undefined);
    rows.push({ label, k, gone: on ? prev - k : undefined, from: prev, mid: times.length ? secs(median(times)) : '-' });
    if (on) prev = k;
  }
  // the falls within the first three minutes, the biggest first
  const early = rows.slice(0, rows.findIndex((r) => r.label === '3min racing') + 1);
  const [worst, next] = early
    .flatMap(({ label, gone }) => (gone ? [{ label, gone }] : []))
    .sort((x, y) => y.gone - x.gone);
  // the two biggest are told apart only when the gap is more than chance makes of so many leavers
  const close = next && worst.gone - next.gone < 2 * Math.sqrt(worst.gone + next.gone);
  return [
    '| 步骤 | 人数 | 占比 | 95% 区间 | 这一步少了 | 时间中位数 |',
    '|---|---|---|---|---|---|',
    ...rows.map((r) => {
      const lost = r.gone ? `${r.gone}（上一步的 ${share(r.gone, r.from)}）` : r.gone === undefined ? '' : '0';
      const mark = r.gone && r.label === worst?.label ? ' ← **最多**' : '';
      const name = r.gone === undefined ? `　${ZH[r.label]}` : ZH[r.label];
      return `| ${name} | ${r.k} | ${share(r.k, n)} | ${range(r.k, n)} | ${lost}${mark} | ${r.mid} |`;
    }),
    '',
    `缩进的几步不是每个人都要走的，不算流失。“最多”只在骑满 3 分钟以前的步骤里比。${
      close ? `排第二的“${ZH[next.label]}”少了 ${next.gone} 个，差得不多，这批人数分不出哪个真的更多。` : ''
    }`,
  ];
}

// ---- one line each -----------------------------------------------------------------------------

/** Sent by the page or by the leaving, not by anything the player did. */
const BACKGROUND = new Set([
  'session_end',
  'performance_sample',
  'quality_changed',
  'board_write',
  'error_report',
  'error_stack',
]);
const abandoned = (e: WireEvent): boolean => e.e === 'progression_failed' && e.d?.reason === 'abandon';
const deed = (e: WireEvent): boolean => !BACKGROUND.has(e.e) && !abandoned(e);

/** The last thing that happened, with the one field that says which. */
export function lastDeed(s: Session): string {
  const e = s.evs.filter(deed).slice(-1)[0];
  if (!e) return '-';
  const which = ['placement', 'step', 'screen', 'upgrade_id', 'mode', 'how', 'id'].map((k) => e.d?.[k]).find(Boolean);
  const race = e.e.startsWith('progression_') && e.d?.career_race ? `第 ${e.d.career_race} 场` : which;
  const ad = e.e === 'ad_interstitial' ? ` ${e.d?.state ?? ''}` : '';
  return `${e.e}${race === undefined ? '' : `（${race}${ad}）`}`;
}

const SCREENS: Record<string, string> = { race: '比赛中', results: '结算', title: '标题', garage: '车库' };
/** The screen they left from: the last `session_end`, unless they came back after it and were not heard leaving. */
export function screen(s: Session): string {
  const end = last(s, 'session_end');
  if (!end) return '没记到';
  if (s.evs.some((e) => e.i > end.i && deed(e))) return '没记到（回来过）';
  const at = String(end.d?.reason ?? '?');
  return SCREENS[at] ?? (at.startsWith('lab_') ? `试验所 ${at.slice(4)}` : at);
}

function lines(ps: Player[], ids: boolean): string[] {
  return [
    `| # | ${ids ? '会话 | ' : ''}来的那天 | 设备 | 走到 | 跑完 | 骑了 | 页面开着 | 最后一个事件 | 离开时在 | 后来 |`,
    `|---|${ids ? '---|' : ''}---|---|---|---|---|---|---|---|---|`,
    ...ps.map((p, i) => {
      const s = p.first;
      const d0 = dayNo(p.all[0]);
      const later = [...new Set(p.all.map((x) => dayNo(x) - d0))].filter((d) => d > 0);
      const back = later.length ? `第 ${later.join('、')} 天` : p.all.length > 1 ? '当天' : '';
      const cells = [dayName(d0), String(facts(s).device ?? '?'), ZH[CHAIN[reach(s)]], `${finished(s)} 场`];
      cells.push(secs(rode(s)), secs(open(s)), lastDeed(s), screen(s), back);
      return `| ${i + 1} | ${ids ? `${s.sid.slice(0, 12)} | ` : ''}${cells.join(' | ')} |`;
    }),
  ];
}

/** How many share the same answer, the most common first. */
function tally(ps: Player[], head: string, of: (s: Session) => string): string[] {
  const by = new Map<string, Player[]>();
  for (const p of ps) by.set(of(p.first), [...(by.get(of(p.first)) ?? []), p]);
  const rows = [...by].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
  return [
    `| ${head} | 人数 | 占比 | 其中骑了不到 3 分钟的 | |`,
    '|---|---|---|---|---|',
    ...rows.map(([k, who]) => {
      const short = who.filter((p) => rode(p.first) < 180).length;
      return `| ${k} | ${who.length} | ${share(who.length, ps.length)} | ${short} | ${weight(who.length, ps.length)} |`;
    }),
  ];
}

// ---- coming back -------------------------------------------------------------------------------

/** Who came back on day `n`, of those whose day `n` is in the data at all. */
export function returned(ps: Player[], n: number, end: number): { back: number; of: number } {
  const due = ps.filter((p) => dayNo(p.all[0]) + n <= end);
  return { back: due.filter((p) => p.all.some((s) => dayNo(s) === dayNo(p.all[0]) + n)).length, of: due.length };
}

// ---- what is raced -----------------------------------------------------------------------------

const CLASSES = ['D', 'C', 'B', 'A', 'S', 'SS', '传奇'];
const KINDS: Record<string, string> = {
  progression_started: '杯赛',
  free_start: '自由赛',
  shift_end: '保安班',
  drace_start: '每日赛',
  launch_start: '弹射假人',
  ev_start: '活动赛',
  mp_start: '联机',
  rally_start: '拉力赛（趟）',
  class_exam: '晋级考',
};
const MODES: Record<string, string> = { tower: '爬塔', hunt: '悬赏', league: '联赛' };

export interface Raced {
  cls: string;
  kind: string;
  n: number;
  who: number;
}

/** The races of these sessions by class and kind, the classes in their order and the kinds by how many. */
export function raced(sessions: Session[]): Raced[] {
  const by = new Map<string, { n: number; who: Set<string> }>();
  const add = (cls: string, kind: string, n: number, who: string): void => {
    const at = by.get(`${cls}|${kind}`) ?? { n: 0, who: new Set() };
    at.n += n;
    if (n > 0) at.who.add(who);
    by.set(`${cls}|${kind}`, at);
  };
  for (const s of sessions) {
    const who = s.uid ?? s.sid;
    // the tower, the hunt and the league set off as free races and say so too (src/lab/core/depart.ts)
    const side = new Map<string, number>();
    for (const e of s.evs) {
      const cls = typeof e.d?.lab_cls === 'number' ? CLASSES[e.d.lab_cls] : '没带档位';
      if (e.e === 'side_start') {
        add(cls, MODES[String(e.d?.mode)] ?? String(e.d?.mode), 1, who);
        side.set(cls, (side.get(cls) ?? 0) + 1);
      } else if (KINDS[e.e] && e.e !== 'free_start') add(cls, KINDS[e.e], 1, who);
    }
    for (const cls of new Set([...CLASSES, '没带档位'])) {
      const free = s.evs.filter(
        (e) => e.e === 'free_start' && (typeof e.d?.lab_cls === 'number' ? CLASSES[e.d.lab_cls] : '没带档位') === cls,
      ).length;
      const own = free - (side.get(cls) ?? 0);
      if (own > 0) add(cls, KINDS.free_start, own, who);
    }
  }
  const order = [...CLASSES, '没带档位'];
  return [...by]
    .map(([k, v]) => ({ cls: k.split('|')[0], kind: k.split('|')[1], n: v.n, who: v.who.size }))
    .sort((a, b) => order.indexOf(a.cls) - order.indexOf(b.cls) || b.n - a.n || (a.kind < b.kind ? -1 : 1));
}

function racedTable(rows: Raced[]): string[] {
  return [
    '| 档位 | 比赛 | 场数 | 占这一档的 | 几个人跑的 |',
    '|---|---|---|---|---|',
    ...rows.map((r) => {
      const all = rows.filter((x) => x.cls === r.cls).reduce((n, x) => n + x.n, 0);
      return `| ${r.cls} | ${r.kind} | ${r.n} | ${share(r.n, all)} | ${r.who} |`;
    }),
  ];
}

// ---- the report --------------------------------------------------------------------------------

export interface Asked {
  /** The days newcomers are taken from (`2026-12-11`), both ends in; the later days still count for coming back. */
  from?: string;
  to?: string;
  /** The players this computer knows for its own. */
  list?: ReadonlySet<string>;
  /** The session ids too, for scripts/telemetry-trace.ts. */
  ids?: boolean;
  /** Without the line per player. */
  brief?: boolean;
}

const BATCHED =
  '这份是 Playgama 的数据：事件约 30 秒发一批，只记这批的时间。所以第几场开跑、跑完、骑满多久这几步的时间最多会晚 30 秒，同一批里谁先谁后是按场次排的。';

export function report(all: Hosted[], ask: Asked = {}): string {
  if (!all.length) return '没有会话。\n';
  const inside = (s: Session): boolean => {
    const d = dayName(dayNo(s));
    return d >= (ask.from ?? '') && d <= (ask.to ?? '9999');
  };
  const { kept, out, unread } = sort(all, ask.list);
  const mine = (p: Player): boolean => p.fresh && inside(p.all[0]);
  const ps = kept.filter(mine);
  const cut = RULES.map(([k, name, how]) => ({ name, how, ps: out[k].filter(mine) }));
  const opened = ps.length + cut.reduce((n, c) => n + c.ps.length, 0);
  const slow = out.software.filter((p) => mine(p) && rode(p.first) >= 60).length;
  const end = Math.max(...all.map(dayNo));
  const builds = new Map<string, number>();
  for (const p of ps) builds.set(p.first.v, (builds.get(p.first.v) ?? 0) + 1);
  const days = [...ps.map((p) => dayNo(p.all[0]))].sort((a, b) => a - b);
  const late = ps.filter((p) => p.first !== p.all[0]);
  const old = kept.filter((p) => p.all.some(inside));
  const rows = raced(old.flatMap((p) => p.all.filter(inside)));
  const d1 = returned(ps, 1, end);
  const d7 = returned(ps, 7, end);
  const again = ps.filter((p) => dayNo(p.all[0]) < end);
  const ever = again.filter((p) => p.all.some((s) => dayNo(s) > dayNo(p.all[0]))).length;
  const span = days.length ? `${dayName(days[0])} 到 ${dayName(days[days.length - 1])}` : '-';

  return [
    '## 新玩家读数报告',
    '',
    margin(ps.length),
    '',
    `- 新玩家来的日子：${span}（UTC）；数据到 ${dayName(end)}。`,
    `- 版本：${[...builds].map(([v, n]) => `${v}（${n} 人）`).join('、') || '-'}`,
    '',
    '### 剔除了谁',
    '',
    `第一次来的一共 ${opened} 人，剔掉 ${opened - ps.length} 人，留下 ${ps.length} 人。一个人只算进第一条碰上的规则。`,
    '',
    '| 规则 | 剔了几个 | 怎么认 |',
    '|---|---|---|',
    ...cut.map((c) => `| ${c.name} | ${c.ps.length} | ${c.how} |`),
    '',
    `- 软件渲染的里面，骑满 1 分钟的有 ${slow} 个：可能是没有显卡的真人，照规则也剔了。`,
    `- 另有 ${unread.filter(inside).length} 次打开，存档还没读到就走了，分不出是谁，不算在上面。`,
    `- 本机名单里有 ${ask.list?.size ?? 0} 个自己的账号。`,
    '',
    '### 第一次会话的漏斗',
    '',
    ...funnel(ps),
    ...(late.length ? ['', `其中 ${late.length} 个人的第一次没点屏幕或者是挂机，算的是后来有人在玩的那一次。`] : []),
    ...(ps.some((p) => p.first.host) ? ['', BATCHED] : []),
    '',
    '### 停在哪',
    '',
    ...tally(ps, '走到的最后一步', (s) => ZH[CHAIN[reach(s)]]),
    '',
    ...tally(ps, '离开时在', screen),
    '',
    '3 个人以上是线索，一半以上是结论。',
    '',
    '### 回来的人',
    '',
    '| | 回来了 | 日子已经到了的 | 占比 | 95% 区间 |',
    '|---|---|---|---|---|',
    `| 第 1 天 | ${d1.back} | ${d1.of} | ${share(d1.back, d1.of)} | ${range(d1.back, d1.of)} |`,
    `| 第 7 天 | ${d7.back} | ${d7.of} | ${share(d7.back, d7.of)} | ${range(d7.back, d7.of)} |`,
    `| 以后任何一天 | ${ever} | ${again.length} | ${share(ever, again.length)} | ${range(ever, again.length)} |`,
    '',
    '第 1 天是来的第二天，按 UTC 的日子算。数据的最后一天要是还没过完，会少算一点。',
    '',
    '### 各档位跑什么',
    '',
    `新老玩家都算，剔除规则一样，一共 ${old.length} 人。`,
    '',
    ...racedTable(rows),
    '',
    '拉力赛一趟算一场（一趟最多八段）。保安班和晋级考只在跑完时有事件，半路走的不在里面；每日赛只记当天第一趟，“再来一次”的不在里面。“没带档位”是还没有档位的老版本。',
    ...(ask.brief ? [] : ['', '### 每个新玩家', '', ...lines(ps, !!ask.ids)]),
    '',
  ].join('\n');
}
