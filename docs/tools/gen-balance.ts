// Writes docs/平衡表.md from the numbers in the code. The code is the source of truth: never edit the table
// by hand, change src/sim/config.ts, ladder.ts, law.ts, src/shop.ts (or wardrobe.ts, weekly.ts, ach2.ts, book.ts,
// adSlots.ts, platformPay.ts) and run this again.
//
//   npx tsx docs/tools/gen-balance.ts            (writes docs/平衡表.md)
//   npx tsx docs/tools/gen-balance.ts --check    (exits 1 if the file on disk is out of date)
//
// `npm run check` runs it with --check (`check:balance`), and tsconfig includes docs/tools so it is typechecked.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as C from '../../src/sim/config';
import * as L from '../../src/sim/ladder';
import * as LAW from '../../src/sim/law';
import * as S from '../../src/shop';
import * as PIT from '../../src/pit';
import { PIT_HEAT } from '../../src/raceOpts';
// S14 and S16: importing wardrobe.ts pushes the later hats, paints and back items onto shop.ts' lists
import * as W from '../../src/wardrobe';
import '../../src/wardrobeMore';
import * as WK from '../../src/weekly';
import * as WP from '../../src/weekPay';
import { CHAIN_LINKS } from '../../src/daily';
import * as A2 from '../../src/ach2';
import * as BK from '../../src/book';
import * as AD from '../../src/adSlots';
import * as PAY from '../../src/paidGoods';
import * as CAP from '../../src/adCap';
import { ACHIEVEMENTS, ACH_ALL, dayMult } from '../../src/rewards';
import { TUNE_MAX } from '../../src/tune';
import { K_CAP, SHAPES } from '../../src/sim/bend';
import { HP_COST, HP_CURVE, upgradePrice } from '../../src/garageRules';
import * as RG from '../../src/rebirthGifts';
import * as CR from '../../src/career';
import * as RR from '../../src/rebirthRule';
import * as LN from '../../src/lab/licence/numbers';
import { CLASSES } from '../../src/sim/classes';
import { CLASS_PRICE } from '../../src/lab/core/price';
import { MEND } from '../../src/streakMend';
import type { Save } from '../../src/meta';
import * as SN from '../../src/season';
import * as EV from '../../src/events';
import * as WB from '../../src/welcome';
import { MP_BEAT, MP_PRIZE, mpPay } from '../../src/mpPrize';
import { CLASS_NAMES } from '../../scripts/grow/model';
import { growTables } from './growTables';
import { roadTables } from './roadTables';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', '平衡表.md');
const md: string[] = [];
const p = (...l: string[]) => md.push(...l);
const row = (...c: (string | number)[]) => `| ${c.join(' | ')} |`;
const head = (...c: string[]) => [row(...c), row(...c.map(() => '---'))];
// Two decimals, but never round a small non-zero value away to "0": that gets two significant digits instead.
const n = (x: number, d = 2): string => {
  if (Number.isInteger(x)) return String(x);
  const f = x.toFixed(d);
  return Number(f) === 0 ? String(Number(x.toPrecision(2))) : f.replace(/0+$/, '').replace(/\.$/, '');
};
const money = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`;
const sgn = (x: number) => (x > 0 ? `+${n(x)}` : n(x));

p('# 平衡表', '');
p(
  '> **以代码为准，本表由脚本生成，不要手改。** 改数值请改 `src/sim/config.ts`、`src/sim/ladder.ts`、`src/sim/law.ts`、`src/shop.ts`、`src/pit.ts`，',
);
p(
  '> 然后运行 `npx tsx docs/tools/gen-balance.ts` 重新生成（`--check` 只检查是否过期）。每个数为什么是这个值，看代码里的注释和它引用的 `§3.3.xx`（在 [轮次/](轮次/README.md) 里）。',
);
p('', `模拟版本 \`SIM_VERSION\` = ${C.SIM_VERSION}，${C.TICK_HZ} Hz 定步长。`, '');

p('## 一局', '');
p(...head('项', '值', '代码'));
p(row('赛道长度', `${C.RACE_LEN} m（× 赛季 len，× 新手前几局的 len）`, '`RACE_LEN`'));
p(row('超时', `${C.TIME_CAP_S} s`, '`TIME_CAP_S`'));
p(row('倒计时', `${C.COUNTDOWN_S} s`, '`COUNTDOWN_S`'));
p(row('第一名过线后收尾', `${C.SWEEP_S} s`, '`SWEEP_S`'));
p(row('道具点（赛道比例）', C.PICKUP_AT.join(' / '), '`PICKUP_AT`'));
p(
  row(
    '路宽 / 车道',
    `半宽 ${C.ROAD_HALF} m，车道 x = ${C.LANE_X.join(' / ')}，第 ${C.ONCOMING_LANE} 道对向`,
    '`ROAD_HALF` `LANE_X`',
  ),
);
p('');

p('## 新手前几局（按已完成局数）', '');
p(...head('第几局', '长度倍数', '车流倍数', '对手极速'));
for (let i = 0; i < C.ROOKIE.rivalTop.length; i++) {
  p(row(i + 1, n(C.rookieEase(i, 'len')), n(C.rookieEase(i, 'traffic')), `${sgn(C.rookieTop(i))} m/s`));
}
const after = C.ROOKIE.rivalTop.length;
p(
  row(
    `${after + 1} 起`,
    n(C.rookieEase(after, 'len')),
    n(C.rookieEase(after, 'traffic')),
    `${sgn(C.rookieTop(after))} m/s`,
  ),
);
p('');

p('## 玩家', '');
p(...head('属性', '基础值', '每级', '上限（级）', '各赛季开放到'));
for (const k of ['top', 'steer', 'hp'] as const) {
  p(
    row(
      k,
      n(C.PLAYER_BASE[k]),
      `+${n(L.UPGRADE_STEP[k])}`,
      L.UPGRADE_MAX[k],
      L.UPGRADE_CAP.map((c, i) => `${L.TIERS[i].name} ${c[k]}`).join(' / '),
    ),
  );
}
p(row('accel', n(C.PLAYER_BASE.accel), '—', '—', '—'), '');
p(
  `三条线的价都再乘执照的档位价（${CLASSES.map((_, i) => `${CLASS_NAMES[i]} ×${CLASS_PRICE[i]}`).join('，')}；§3.3.208，\`upgradePrice\`）。下面写的是 D 档的价。升级价格是 \`upgradeCost(level)\`（\`src/sim/config.ts\`），level 是当前等级（买第 level+1 级）：`,
  '',
);
const maxLv = Math.max(L.UPGRADE_MAX.top, L.UPGRADE_MAX.steer, L.UPGRADE_MAX.hp);
p(...head('当前等级', ...Array.from({ length: maxLv }, (_, i) => String(i))));
p(row('价格', ...Array.from({ length: maxLv }, (_, i) => money(C.upgradeCost(i)))));
const total = (k: 'top' | 'steer' | 'hp') =>
  Array.from({ length: L.UPGRADE_MAX[k] }, (_, i) => C.upgradeCost(i)).reduce((a, b) => a + b, 0);
p('', `全部买满：top ${money(total('top'))}，steer ${money(total('steer'))}（hp 不走这张表，见下）。`, '');
p(
  `hp（抗揍）从 T07（§3.3.127）起单独定价：第 1/2/3 级基价 ${HP_COST.map(money).join(' / ')} × 本站奖金倍数^${HP_CURVE}，取整到 10（\`src/garageRules.ts\`）。每级要等到对应赛季才开，所以按"在该赛季第一站买"：`,
  '',
);
p(...head('级', '最早的站', '价格'));
{
  let sum = 0;
  for (let lv = 0; lv < L.UPGRADE_MAX.hp; lv++) {
    const t = L.UPGRADE_CAP.findIndex((c) => c.hp > lv);
    const at = { div: 0, tier: t, endless: 0, up: { top: 0, steer: 0, hp: lv } } as Save;
    const pr = upgradePrice(at, 'hp') ?? 0;
    sum += pr;
    p(row(lv + 1, L.stage(0, t).name, money(pr)));
  }
  p('', `三级合计（各在最早的站买）：${money(sum)}；在本赛季最后一站买更贵。`, '');
}

p('## 弯道（S17）', '');
p(
  `弯里往外的推力 = ${n(C.BEND.push)} × v² × 曲率 × (基础操控 ${n(C.PLAYER_BASE.steer)} / 自己的操控) m/s，最多 ${n(C.BEND.max)} m/s（\`BEND\`）。` +
    `AI 看前方 ${n(C.BEND.look)} s 的推力、提前靠进去 ${n(C.BEND.lead)} 份；车流在车道里偏外 推力 × ${n(C.BEND.car)} m。`,
  '',
);
const fullSteer = C.PLAYER_BASE.steer + L.UPGRADE_STEP.steer * L.UPGRADE_MAX.steer;
const push = (k: number, steer: number) =>
  Math.min(C.BEND.max, C.BEND.push * C.PLAYER_BASE.top ** 2 * k * (C.PLAYER_BASE.steer / steer));
p(...head('路形', '弯的曲率（1/m）', '峰值上限', `基础车速 ${n(C.PLAYER_BASE.top)} m/s 的峰值推力`, '操控满级'));
for (const z of [
  'rookie',
  'meadow',
  'desert',
  'autumn',
  'snow',
  'dusk',
  'harbour',
  'lot',
  'airport',
  'park',
  'track',
] as const) {
  const sh = SHAPES[z];
  const top = Math.min(sh.k[1], K_CAP, sh.kCap ?? K_CAP);
  p(
    row(
      z,
      `${n(sh.k[0], 4)}–${n(sh.k[1], 4)}`,
      n(top, 4),
      `${n(push(top, C.PLAYER_BASE.steer))} m/s`,
      `${n(push(top, fullSteer))} m/s`,
    ),
  );
}
p('', 'rookie 是新手杯（生涯前三局）的路形。', '');

p('## 载具', '');
p(...head('载具', '价格', '解锁阶（rung）', 'top', 'steer', 'hp', 'accel'));
const licence = (cls: number) => `执照 ${['D', 'C', 'B', 'A', 'S', 'SS', 'Legend'][cls]}`;
for (const v of L.VEHICLES)
  p(row(v.name, money(v.price), v.cls ? licence(v.cls) : v.rung, sgn(v.top), sgn(v.steer), sgn(v.hp), sgn(v.accel)));
p(
  '',
  `rung = 赛季 × ${L.DIVISIONS.length} + 级别，0 是生涯第一站。写着执照的到那一级才卖，价格是 $30,000 × 那一级的档位价。`,
  '',
);

p('## 生涯：级别 × 赛季', '');
p(`前 ${L.PROMOTE} 名升级别；赢下最高级别的杯进入下一赛季、回到第一个级别。`, '');
p(...head('级别', '场景', 'mind', '车流', '保安车', '奖金倍数', '坡道', '施工', '近道'));
for (const d of L.DIVISIONS)
  p(row(d.name, d.env, n(d.mind), n(d.traffic), d.patrol, n(d.prize), d.ramps, d.works, d.cuts));
p('');
p(
  ...head(
    '赛季',
    '对手加速 m/s（各级别）',
    'mind',
    '对手 hp',
    '对手伤害',
    '车流',
    '车速 +m/s',
    '保安车',
    '奖金倍数',
    '长度',
  ),
);
for (const t of L.TIERS)
  p(
    row(
      t.name,
      t.top.map((x) => sgn(x)).join(' / '),
      sgn(t.mind),
      sgn(t.hp),
      sgn(t.dmg),
      n(t.traffic),
      sgn(t.flow),
      sgn(t.patrol),
      n(t.prize),
      n(t.len),
    ),
  );
p(
  '',
  `领先量 \`LEAD\`：玩家在第一阶领先 ${L.LEAD[0]} m/s，最后一阶 ${L.LEAD[1]} m/s。对手横移 \`RIVAL_STEER\` ${L.RIVAL_STEER} m/s（按极速 ${L.RIVAL_SPEED} 等比缩放）。`,
  '',
);
p('每一站合起来（`stage(div, tier)`）：', '');
p(
  ...head(
    'rung',
    '站',
    '对手加速',
    'mind',
    '对手 hp/伤害',
    '车流',
    '保安车',
    '奖金倍数',
    '第一名奖金',
    '长度 m',
    '玩家载具 / 升级（careerGear）',
  ),
);
for (let t = 0; t < L.TIERS.length; t++)
  for (let d = 0; d < L.DIVISIONS.length; d++) {
    const s = L.stage(d, t);
    const g = L.careerGear(d, t);
    p(
      row(
        L.rung(d, t),
        s.name,
        sgn(s.top),
        n(s.mind),
        `${sgn(s.hp)} / ${sgn(s.dmg)}`,
        n(s.traffic),
        s.patrol,
        n(s.prize),
        money(C.PRIZE[0] * s.prize),
        Math.round(C.RACE_LEN * s.len),
        `${L.VEHICLES[g.vehicle].name}，${g.up.top}/${g.up.steer}/${g.up.hp}`,
      ),
    );
  }
const E = L.ENDLESS;
p(
  '',
  `生涯之后（Legend 最高级别每拿一次冠军 +1 级）：每级对手 +${E.top} m/s、mind +${E.mind}（最多 +${E.mindMax}）、每 ${E.hpEvery} 级 +1 hp、车流 +${n(E.traffic * 100)}%（最多 ${E.trafficMax} 级）、奖金 +${n(E.prize * 100)}%。`,
  '',
);

p(...roadTables(row, head, n));

p('## 奖金（第一个级别的钱，乘以该站奖金倍数）', '');
p(...head('名次', ...C.PRIZE.map((_, i) => String(i + 1))));
p(row('奖金', ...C.PRIZE.map(money)), '');
p(...head('额外', '值'));
p(row('打下车 `KO_BONUS`', money(C.KO_BONUS)));
p(row('推进车流/护栏 `SHOVE_BONUS`', money(C.SHOVE_BONUS)));
p(row(`仇人（被同一人打下 ${C.GRUDGE_AT} 次）\`GRUDGE_BONUS\``, money(C.GRUDGE_BONUS)));
p(row('擦车 `FLAIR.nearPay`', `${money(C.FLAIR.nearPay)}（≥ ${C.FLAIR.nearSpeed} m/s，间隙 ≤ ${C.FLAIR.nearGap} m）`));
p(
  row(
    '连续 KO `FLAIR.chainPay`',
    `每环 ${money(C.FLAIR.chainPay)}，${C.FLAIR.chainS} s 内，最多 ${C.FLAIR.chainMax} 环`,
  ),
);
p(
  row(
    '保安班 `CHASE`',
    `每抓一个 ${money(C.CHASE.bounty)}，全抓 ${money(C.CHASE.sweep)}，× 奖金倍数^${C.CHASE.curve}，${C.CHASE.unlock} 局后开放`,
  ),
);
p(row('宿敌 `NEMESIS`', `对手 +${C.NEMESIS.top} m/s、aggr +${C.NEMESIS.aggr}、+${C.NEMESIS.hp} hp`));
p('');

p('## 战斗', '');
p(...head('项', '值'));
p(row('出手范围', `横 ${C.ATTACK.minX}–${C.ATTACK.reachX} m，纵 ${C.ATTACK.reachZ} m`));
p(row('前摇', `玩家 ${C.ATTACK.windup} tick，AI ${C.ATTACK.windupAI} tick；冷却 ${C.ATTACK.cooldown} tick`));
p(row('打中', `对方速度 ×${C.ATTACK.slow}，自己出手 ×${C.ATTACK.selfSlow}（打中打空都扣）`));
p(row('破绽反击', `AI 打空后 ${C.ATTACK.open} tick，反击 +${C.ATTACK.counterDmg} 伤害并缴械`));
p(row('蓄力重击', `${C.CHARGE.min}–${C.CHARGE.full} tick，满蓄 +${C.CHARGE.dmg} 伤害、+${C.CHARGE.reach} m 范围`));
for (const [k, w] of Object.entries(C.WEAPON)) {
  const more = [w.cd && `等 ${w.cd} 倍`, w.uses && `打 ${w.uses} 下就断`, w.cls && `${licence(w.cls)} 级起`];
  p(
    row(
      `武器 ${k}`,
      [`伤害 ${w.dmg}，范围 +${w.reach}，${w.pull ? '往回拽' : '推力'} +${w.push}`, ...more.filter(Boolean)].join('，'),
    ),
  );
}
p(row('抢武器 `STEAL`', `玩家 ${n(C.STEAL.player * 100)}%，AI ${n(C.STEAL.ai * 100)}%`));
p(row('对手 hp', `${C.RIVAL_HP}（+ 赛季 hp）`));
p(row('无敌帧', `${C.INVULN_TICKS} tick`));
p('');

p('## 对手名单', '');
p(...head('名字', 'top m/s', 'aggr', 'aware', '起手武器'));
for (const r of C.ROSTER) p(row(r.name, n(r.top), n(r.aggr), n(r.aware), r.weapon ?? '—'));
p('');

p('## 保安车和通缉', '');
p(...head('项', '值'));
p(row('每局数量', `${LAW.PATROL.count[0]}–${LAW.PATROL.count[1]}（+ 站的 patrol）`));
p(
  row(
    '拦谁',
    `身边 ${LAW.PATROL.pack} m 内有对手时，玩家和他们里随机挑一个，每颗通缉星玩家多算一份；身边没人、或由头目招来的找玩家`,
  ),
);
p(
  row(
    '罚款（第一个级别的钱）',
    `靠边 $${LAW.PATROL.fine} + $${LAW.PATROL.fineStar}/星；逃跑 $${LAW.PATROL.ticket} + $${LAW.PATROL.ticketStar}/星，× 奖金倍数`,
  ),
);
p(
  row(
    '通缉星',
    `最多 ${LAW.HEAT.max}；附近出手 +${LAW.HEAT.hit}/下，打下车 +${LAW.HEAT.down}，逃跑 +${LAW.HEAT.flee}，靠边 −${LAW.HEAT.comply}，每秒 −${LAW.HEAT.decay}`,
  ),
);
p('');

p('## 商店', '');
p(`带进场的武器（每局一件，价格 = 基价 × 奖金倍数^${S.CARRY_CURVE} × 执照档倍数，取整到 10；下表是 D 档）：`, '');
const kinds = Object.keys(S.CARRY) as C.WeaponKind[];
p(...head('站', ...kinds));
for (let t = 0; t < L.TIERS.length; t++)
  for (let d = 0; d < L.DIVISIONS.length; d++) {
    // carryPrice reads only div, tier, endless and reborn from the save.
    const at = { div: d, tier: t, endless: 0, reborn: 0 } as Parameters<typeof S.carryPrice>[0];
    p(row(L.stage(d, t).name, ...kinds.map((k) => money(S.carryPrice(at, k)))));
  }
p(
  '',
  `外观（只用表演奖金 \`save.show\` 买，§3.3.79；S14 起涂装 ${S.PAINTS.length}、帽子 ${S.HATS.length}、背饰 ${S.BACKS.length - 1}，价格写 0 的不卖，来源见最后一列）：`,
  '',
);
const RARITY = ['普通', '稀有', '史诗', '传说'];
const SOURCE = {
  shop: '商店',
  week: '周任务',
  book: '图鉴',
  ach: '成就',
  reborn: '晋级',
  track: '进度轨',
  level: '假人等级',
  sponsor: '赞助声望',
  league: '联赛前五',
} as const;
const sale = (tier: number) => (tier === S.NOT_SOLD ? '不卖' : L.TIERS[tier].name);
const from = (k: S.Wardrobe, i: number) => {
  const r = S.PAINTS[i]?.reborn;
  return k === 'paint' && r ? `晋到第 ${r + 1} 档送` : SOURCE[W.source(k, i)];
};
p(...head('涂装', '价格', '开卖赛季', '稀有度', '来源'));
S.PAINTS.forEach((x, i) =>
  p(row(`paint${i}`, money(x.price), sale(S.PAINT_TIER[i]), RARITY[W.rarity('paint', i)], from('paint', i))),
);
p('');
p(...head('帽子', '价格', '开卖赛季', '稀有度', '来源'));
S.HATS.forEach((h, i) =>
  p(row(h, money(S.HAT_PRICE[i]), sale(S.HAT_TIER[i]), RARITY[W.rarity('hat', i)], from('hat', i))),
);
p('');
p(...head('背饰', '价格', '开卖赛季', '稀有度', '来源'));
S.BACKS.forEach((b, i) =>
  p(row(b, money(S.BACK_PRICE[i]), sale(S.BACK_TIER[i]), RARITY[W.rarity('back', i)], from('back', i))),
);
const wardrobe =
  S.PAINTS.reduce((a, x) => a + x.price, 0) +
  S.HAT_PRICE.reduce((a, b) => a + b, 0) +
  S.BACK_PRICE.reduce((a, b) => a + b, 0);
p('', `整个衣柜（只算卖的）${money(wardrobe)}：涂装、帽子、背饰合计，三张表各自的价格相加。`, '');

p('## 周任务（S14）', '');
const wk0 = dayMult(L.stage(0, 0).prize);
const wk1 = dayMult(L.stage(L.DIVISIONS.length - 1, L.TIERS.length - 1).prize);
p(
  `每个 UTC 周（周一到周一）${WK.PER_WEEK} 个任务，其中一个总是 \`theme\`（本周主题自由赛）。每个任务做完付 ${WP.WEEK_PAY} × 当前站的日倍数（\`dayMult\` = √奖金倍数；第一站 ×${n(wk0)}，最后一站 ×${n(wk1)}，即 ${money(WP.WEEK_PAY * wk0)} 到 ${money(WP.WEEK_PAY * wk1)}）。六个都做完给本周的史诗外观（\`EPIC\`，共 ${W.EPIC.length} 件，按周轮流；已全有就改发 ${money(WP.PRIZE_SHOW)} 表演奖金）。看广告推进一格（S16）：目标的 1/5，向上取整。`,
  '',
);
p(...head('任务', '目标', '看广告推进一格'));
for (const [k, g] of Object.entries(WK.WGOALS)) p(row(`\`${k}\``, g, WP.weekStep(k as WK.WKind)));
p('', `连击类（\`chain\`）一次要连续 ${CHAIN_LINKS} 环以上。`, '');

p('## 成就（S14 分级）', '');
p(
  `${ACHIEVEMENTS.length} 个老成就加 ${A2.ACH2_IDS.length} 个分级成就，共 ${A2.achTotal()} 个（\`ACH_ALL\` = ${ACH_ALL}，标题卡的计数用它）。老成就付现金，分级成就付表演奖金；最后一档的目标写 "全部" 的，等于图鉴里东西的总数。`,
  '',
);
p(...head('轨道', '目标（各档）', '表演奖金（各档）', '最后一档另给'));
for (const t of A2.TRACKS) {
  const prize = t.prize ? `${t.prize.k}${t.prize.i}（${RARITY[W.rarity(t.prize.k, t.prize.i)]}）` : '—';
  p(row(`\`${t.id}\``, t.steps.map((s) => s || '全部').join(' / '), t.pay.map(money).join(' / '), prize));
}
p('');
p(...head('图鉴页', '集齐奖励'));
for (const pg of BK.PAGES) {
  const z = BK.PAGE_PRIZE[pg];
  p(row(`\`${pg}\``, typeof z === 'number' ? `${money(z)} 表演奖金` : `${z.k}${z.i}`));
}
p('');

p('## 激励位和内购（S16、T13）', '');
p(`激励位每个 UTC 日的次数上限（\`CAP\`）；没有广告可看或当天用完，按钮不画。`, '');
p(...head('位', '每日上限', '给什么'));
const gives: Record<AD.Slot, string> = {
  daily_swap: '换掉一个没做完的每日挑战',
  week_step: '周任务推进一格',
  free_tune: `免费一级改装（单项最多 ${TUNE_MAX} 级）`,
  test_ride: '试骑一辆没买的车，管下一场杯赛',
  streak_mend: '补回只断了一天的连登（每 UTC 周一次，和现金补签共用）',
};
for (const [k, c] of Object.entries(AD.CAP)) p(row(`\`${k}\``, c, gives[k as AD.Slot]));
// T13 (§3.3.133): the two "double it" offers, counted beside them (src/adCap.ts)
const dbl: Record<CAP.Double, string> = {
  double_cash: '结算卡把这一局赢的钱翻倍（只在真看完、真给了钱时记一次）',
  launch_double: '弹射小游戏把这次的钱翻倍',
};
/** P08: what the packs cost on Playgama: the small one's price there, the other two as proposed. Only for this table. */
const PACK_USD: Record<PAY.Pack, number> = { cash_pack_small: 0.99, cash_pack_medium: 2.99, cash_pack_large: 7.99 };
const packAt = (id: PAY.Pack, div: number, tier: number, reborn: number): number =>
  PAY.packCash({ div, tier, endless: 0, reborn } as Save, id);
for (const [k, c] of Object.entries(CAP.DOUBLE_CAP)) p(row(`\`${k}\``, c, dbl[k as CAP.Double]));
p(
  row('`streak_double`', 1, '连登奖励翻倍：连登每天只发一次，翻倍跟着它（`streak.doubled`），不另计数'),
  '',
  `内购五件（T13 三件，P08 加两档现金包）：\`no_ads\`（永久，去掉插屏，激励位照旧）、\`starter_pack\`（永久，${L.VEHICLES[PAY.STARTER.ride].name} 一辆、${money(PAY.STARTER.cash)} 现金、帽子 ${S.HATS[PAY.STARTER.hat]}）和三档现金包 \`cash_pack_small\`、\`cash_pack_medium\`、\`cash_pack_large\`（消耗品，可反复买：发一次现金就在平台上消耗掉，消耗过的不恢复）。价格由各平台后台定，游戏只读目录（Playgama 现在五件依次是 $2.99 / $4.99 / $0.99 / $2.99 / $7.99）。店里只列平台目录里标了价的；一件都没有就不出商店入口。`,
  '',
  `现金包 = 场数（${PAY.PACK_IDS.map((id) => PAY.PACKS[id]).join(' / ')}）× 冠军奖金（${money(C.PRIZE[0])}）× 本站奖金倍数 × 执照档倍数，取整到 10（\`src/paidGoods.ts\` 的 \`packCash\`），也就是本站这么多场第一的钱，跟着进度和执照涨，到哪一档都值同样多场。档越大每一块钱买到的越多：按上面的价，每美元 ${PAY.PACK_IDS.map((id) => (PAY.PACKS[id] / PACK_USD[id]).toFixed(2)).join(' / ')} 场第一。买不到进度：车按站解锁，改装按赛季封顶。按标价每美元算，新手包（第一站约 ${money(Math.round((L.VEHICLES[PAY.STARTER.ride].price + PAY.STARTER.cash) / 4.99))}/美元，还带帽子）比三档现金包（第一站约 ${PAY.PACK_IDS.map((id) => money(Math.round(packAt(id, 0, 0, 0) / PACK_USD[id]))).join(' / ')} 每美元）都划算。`,
  '',
);
p(...head('站（D 档）', '小', '中', '大'));
for (let t = 0; t < L.TIERS.length; t++)
  for (let d = 0; d < L.DIVISIONS.length; d++)
    p(row(L.stage(d, t).name, ...PAY.PACK_IDS.map((id) => money(packAt(id, d, t, 0)))));
p('');
p(...head('执照', '第一站：小', '中', '大', '最后一站：小', '中', '大'));
for (let k = 0; k < 7; k++)
  p(
    row(
      licence(k).replace('执照 ', ''),
      ...PAY.PACK_IDS.map((id) => money(packAt(id, 0, 0, k))),
      ...PAY.PACK_IDS.map((id) => money(packAt(id, L.DIVISIONS.length - 1, L.TIERS.length - 1, k))),
    ),
  );
p('');

p('## 维修区（S13）', '');
const deals = Object.entries(PIT.PIT.deals)
  .map(([k, v]) => `${k} ×${v}`)
  .join('、');
p(
  `每样只管下一局杯赛（名牌管 ${PIT.PIT.plateDays} 天），用完再买。保险 = 本站奖金 × ${PIT.PIT.insure}，贿赂 = 本站奖金 × ${PIT.PIT.bribe}；其余 = 系数 × 本站奖金^0.45 × 执照档倍数，取整到 10（\`src/pit.ts\` 的 \`PIT\`）。`,
  `赞助合同押金系数 ${PIT.PIT.stake}，连守 ${PIT.PIT.races} 局赔回押金的倍数：${deals}；kos 要 ${PIT.PIT.races} 局里打下的人数不少于自己平均速度的 ${PIT.PIT.kosOver} 倍（至少 ${PIT.PIT.kosMin} 个；速度是每局击倒数的滑动平均，每局占 1/5）；clean 要每局罚款都不到一张零星罚单（每次都靠边就守得住，跑一次就破）。保险最多赔回一张满星罚单。烟花、入场、名牌只用表演奖金。贿赂、队友${PIT.SIM_READY ? `只管下一场杯赛（贿赂：热度封顶 \`PIT_HEAT\` = ${PIT_HEAT} 星，\`src/raceOpts.ts\`；队友：\`src/sim/wingman.ts\`）` : '还没上架（`SIM_READY` = false）'}。`,
  '',
);
const svc = ['insure', 'fx', 'intro', 'plate', 'bribe', 'mate'] as const;
p(...head('站（D 档）', '保险', '合同押金', '烟花', '入场', '名牌', '贿赂', '队友'));
for (let t = 0; t < L.TIERS.length; t++)
  for (let d = 0; d < L.DIVISIONS.length; d++) {
    // the prices read only where the career stands and how often it was rebuilt
    const at = { div: d, tier: t, endless: 0, reborn: 0 } as Save;
    const pr = svc.map((k) => money(PIT.price(at, k)));
    p(row(L.stage(d, t).name, pr[0], money(PIT.stakeOf(at)), ...pr.slice(1)));
  }
p('', '## 执照（S13 重造，G10 改成晋级）', '');
p(
  `拿下 Legend 赛季冠军后，对下一档考官考一局，排在考官前面就过；晋级把赛季、杯赛进度和三条升级线清零，现金、车和 \`save.lab\` 留着。之后每局和杯赛奖金乘上档位倍数，维修区、随身武器的现金价格跟着乘。存档里 \`reborn\` 就是档位，封顶第 ${RR.LAST_CLASS + 1} 档（老存档重造得更多的，数留着，按最后一档算）。名牌边框见 \`src/rebirthGifts.ts\`。`,
  '',
  `对手战力 = 极速表的基准（\`src/sim/classes.ts\`）× 赛季难度：每档三个赛季各一个倍数，D 档不乘，C 档 ×${LN.HARD[1].join(' / ×')}，其余见下表；Legend 档无尽每级再 ×${LN.ENDLESS}（\`src/lab/licence/numbers.ts\`）。考官是下一档第一赛季的基准，不乘难度。战力到推荐值的 ${LN.SKIP_AT} 倍，一局定整个杯赛，要第一，奖金是整个杯赛的 ${CR.SKIP_PAY * 100}%。`,
  '',
);
p(...head('执照档', '奖金倍数', '难度倍数', '对手战力（三个赛季）', '考官', '送的涂装', '名牌边框'));
for (let k = 0; k <= RR.LAST_CLASS; k++) {
  const paint = S.PAINTS.findIndex((x) => x.reborn === k);
  const foe = CLASSES[k].foe.map((f, i) => Math.round(f * LN.hard(k, i)));
  p(
    row(
      ['D', 'C', 'B', 'A', 'S', 'SS', 'Legend'][k],
      `×${n(CR.rebornPay(k))}`,
      `×${LN.HARD[k].join(' / ×')}`,
      foe.join(' / '),
      CLASSES[k + 1]?.foe[0] ?? '—',
      k === 0 || paint < 0 ? '—' : `paint${paint}`,
      RG.frameOf(k) ?? '—',
    ),
  );
}
p('');
p(
  '## 连登补签（T07）',
  '',
  `漏了正好一天、原来连登至少 2 天时，回来的那天可以补回：花 ${MEND.perDay} × 日倍数 × min(原天数, ${MEND.days}) 现金，或看一次激励广告（\`streak_mend\`）；每个 UTC 周一次。补回后今天算原连登的下一天，当天的差价当场补发（\`src/streakMend.ts\`）。第一站补 7 天连登 ${money(MEND.perDay * MEND.days * dayMult(L.stage(0, 0).prize))}，最后一站 ${money(Math.round((MEND.perDay * MEND.days * dayMult(L.stage(L.DIVISIONS.length - 1, L.TIERS.length - 1).prize)) / 10) * 10)}。`,
  '',
);

// T11 (§3.3.134): the progress track, the events, the welcome back
const m0 = dayMult(L.stage(0, 0).prize);
const mN = dayMult(L.stage(L.DIVISIONS.length - 1, L.TIERS.length - 1).prize);
const r10 = (x: number) => Math.round(x / 10) * 10;
const trackCashAll = (m: number) =>
  Array.from({ length: SN.TIERS }, (_, i) => SN.rewardAt(i + 1, 0, m)).reduce(
    (a, r) => a + (r.kind === 'cash' ? r.n : 0),
    0,
  );
const trackShowAll = Object.values(SN.TRACK_SHOW).reduce((a, b) => a + b, 0);
p(
  '## 进度轨（T11）',
  '',
  `一期 ${SN.SEASON_WEEKS} 个 UTC 周（从周一起），${SN.TIERS} 级，每级 ${SN.TIER_PTS} 分。积分：每局 ${SN.PTS.race}，每个每日挑战 ${SN.PTS.daily}，每个周任务 ${SN.PTS.week}，活动比赛再加 ${SN.PTS.event}，活动目标和回归目标另给。现金级付 (${SN.trackCash(0)} + 10 × 级数) × 日倍数，每 5 级付表演奖金，第 ${SN.TIERS} 级是本期涂装（共 ${W.TRACK_PAINTS.length} 套，按期轮流；已有就改发 ${money(SN.LOOK_SHOW)} 表演奖金）。期末没领的作废。免费，没有付费档。`,
  `整条轨的现金：第一站 ${money(trackCashAll(m0))}，最后一站 ${money(trackCashAll(mN))}；表演奖金 ${money(trackShowAll)}。`,
  '',
);
p(...head('级', '表演奖金'));
for (const [k, v] of Object.entries(SN.TRACK_SHOW)) p(row(k, money(v)));
p(
  '',
  '## 限时活动（T11）',
  '',
  `每个 UTC 周一场，${EV.RECIPES.length} 套规则按周轮流（步长 3，不会连着两周一样），长 3–5 天，总在下周一 00:00 UTC 结束。首局付 ${EV.EV_FIRST} × 日倍数（第一站 ${money(r10(EV.EV_FIRST * m0))}，最后一站 ${money(r10(EV.EV_FIRST * mN))}）；本周最好一局到分数目标当场付。本周榜留最好的 ${EV.EV_TOP} 局。`,
  '',
);
p(...head('目标分', '现金（× 日倍数）', '表演奖金', '进度轨积分'));
for (const g of EV.EV_GOALS) p(row(g.at, g.cash ? money(g.cash) : '—', g.show ? money(g.show) : '—', g.pts));
p('', ...head('规则', '突变', '首领', '开局武器', '队友'));
for (const r of EV.RECIPES) p(row(`\`${r.id}\``, r.mut, r.boss ? '有' : '—', r.weapon ?? '—', r.wingman ? '有' : '—'));
p(
  '',
  '## 回归礼（T11）',
  '',
  `离开 ${WB.AWAY_DAYS} 天以上回来（周任务开放后），送 ${WB.WB_CASH} × 日倍数现金和 ${money(WB.WB_SHOW)} 表演奖金，并开一个目标：${WB.WB_DAYS} 天内跑 ${WB.WB_RACES} 局，付 ${WB.WB_GOAL_CASH} × 日倍数和 ${WB.WB_GOAL_PTS} 进度轨积分。两次回归礼至少隔 ${WB.WB_EVERY} 天。`,
  '',
);

// T17 (§3.3.142): what a multiplayer race pays, each client into its own save
const mpFirst: Save = { div: 0, tier: 0, endless: 0, reborn: 0 } as Save;
const mpLast: Save = { div: L.DIVISIONS.length - 1, tier: L.TIERS.length - 1, endless: 0, reborn: 0 } as Save;
p(
  '## 联机比赛（T17）',
  '',
  `按名次付和杯赛一样的奖金（× 所在站的倍数和重生倍数），每有一个别的真人排在后面（或没跑完）再加 ${MP_BEAT}。一个人对 7 个 AI 只拿杯赛的钱；没有击倒奖、花样奖。每个客户端只付自己那一份进自己的存档（\`src/mpPrize.ts\`）。`,
  '',
);
p(...head('名次', '奖金（第一站）', '第一站，赢 1 个真人', '最后一站', '最后一站，赢 3 个真人'));
for (let i = 0; i < MP_PRIZE.length; i++)
  p(
    row(
      i + 1,
      money(mpPay(mpFirst, i + 1, 0)),
      money(mpPay(mpFirst, i + 1, 1)),
      money(mpPay(mpLast, i + 1, 0)),
      money(mpPay(mpLast, i + 1, 3)),
    ),
  );
p('');
p(...growTables());

const text = md.join('\n');
if (process.argv.includes('--check')) {
  let disk = '';
  try {
    disk = readFileSync(out, 'utf8').replace(/\r\n/g, '\n');
  } catch {
    /* a missing file counts as out of date */
  }
  if (disk !== text) {
    console.error('docs/平衡表.md is out of date: run npx tsx docs/tools/gen-balance.ts');
    process.exit(1);
  }
  console.log('docs/平衡表.md is up to date');
} else {
  writeFileSync(out, text);
  console.log(`wrote ${out}`);
}
