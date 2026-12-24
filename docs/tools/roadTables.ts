// G18a, G18b: the balance table's part on the licence classes' roads and rules (src/sim/roads.ts, puddles.ts, wrongWay.ts, fun.ts).

import * as C from '../../src/sim/config';
import { CLASS_NAMES } from '../../scripts/grow/model';
import { BOSS, BOSS_MOVE, MUTATOR, MUTATORS } from '../../src/sim/fun';
import { DIVISIONS } from '../../src/sim/ladder';
import { PUDDLE } from '../../src/sim/puddles';
import {
  CLASS_ROADS,
  CLASS_RULES,
  LEGEND,
  LEGEND_ROUND,
  NEW_ROADS,
  NIGHT,
  ROAD_HAZARD,
  roadId,
} from '../../src/sim/roads';
import { HABITS } from '../../src/sim/wingman';
import { WRONG } from '../../src/sim/wrongWay';

/** The lines of the section. `row`, `head` and `n` are gen-balance's. */
export function roadTables(
  row: (...c: (string | number)[]) => string,
  head: (...c: string[]) => string[],
  n: (x: number, d?: number) => string,
): string[] {
  const all = [...DIVISIONS, ...NEW_ROADS];
  const { lift, cart, tug, cup, sled } = ROAD_HAZARD;
  const out = [
    '## 执照档的路和规则（G18a、G18b）',
    '',
    '路按档换，难度（对手、车流、奖金）仍跟着级别的格子走。被挤出去的路留在自选赛。规则只在杯赛和保安班里有。',
    '',
    ...head('档', ...DIVISIONS.map((_, i) => `第 ${i + 1} 格`), '规则'),
  ];
  CLASS_ROADS.forEach((ids, i) => {
    const r = CLASS_RULES[i];
    const rules = [
      r.rain ? '雨天积水' : '',
      r.night ? '夜战' : '',
      r.two ? '最后一场双头目' : '',
      r.twist ? '每场一条整活规则' : '',
      r.wrong ? '逆行车' : '',
    ]
      .filter(Boolean)
      .join('、');
    out.push(row(CLASS_NAMES[i], ...ids.map((id) => all[id].name), rules || '—'));
  });
  const season = (tier: number, plus = 0) =>
    DIVISIONS.map((_, d) => all[roadId(d, LEGEND, undefined, tier, plus)].name).join('、');
  out.push(
    '',
    `传奇档十条路轮着走，上表是第 1 季。转一圈的顺序：${LEGEND_ROUND.map((id) => all[id].name).join(' → ')}。` +
      `第 2 季：${season(1)}；第 3 季：${season(2)}；之后每个 +N 往前挪一条（+1：${season(2, 1)}）。`,
  );
  out.push('', ...head('新路', '场景', '坡道', '施工', '近道'));
  for (const r of NEW_ROADS) out.push(row(r.name, r.env, r.ramps, r.works, r.cuts));
  out.push(
    '',
    `港口的叉车：每场 ${lift.count} 辆，来回 ${n(lift.roam)} m，${n(lift.speed)} m/s，撞上就摔。` +
      `停车场的推车：每场 ${cart.count} 串、每串 ${cart.n} 辆，${n(cart.speed)} m/s，撞上被推 ${n(cart.push)} m/s、车速 × ${n(cart.slow)}，不会直接摔。`,
    '',
    `机场的行李车：每场 ${tug.count} 列、每列一头两厢，相隔 ${n(tug.apart)} m，${n(tug.speed)} m/s 横穿，撞上就摔。` +
      `游乐园的茶杯：每场 ${cup.count} 个，来回 ${n(cup.roam)} m，${n(cup.speed)} m/s，撞上按来的方向弹回去 ${n(cup.push)} m/s、车速 × ${n(cup.slow)}，不会直接摔。` +
      `试验场的碰撞台车：每场 ${sled.count} 台，在路边停 ${n(sled.wait)} s（最后 ${n(sled.warn)} s 亮灯），再以 ${n(sled.speed)} m/s 冲过去，撞上就摔。`,
    '',
    `雨天积水 \`PUDDLE\`：每 ${PUDDLE.every} m 一片（从全程 ${n(PUDDLE.from * 100)}% 到 ${n(PUDDLE.to * 100)}%），宽 ${PUDDLE.w.map((x) => n(x)).join('–')} m、长 ${PUDDLE.len.join('–')} m；` +
      `水里操控 × ${n(PUDDLE.grip)}，横移超过 ${n(PUDDLE.side)} m/s 连着 ${PUDDLE.hold} 拍（${n(PUDDLE.hold / C.TICK_HZ)} s）就摔，车速低于 ${PUDDLE.minSpeed} m/s 不会。`,
    '',
    `夜战 \`NIGHT\`：开赛 ${NIGHT.openAt} s 起混混成对埋伏，爬起来 ${NIGHT.settle} s 后可能有下一对；` +
      `比玩家快 ${n(NIGHT.top)} m/s，hp ${NIGHT.hp}，伤害 × ${n(NIGHT.hit)}，都带球棒；对手里每 ${NIGHT.armed} 个有 1 个从起跑就带球棒。`,
    '',
    `双头目：杯赛最后一场（只有一场的考试和跳级赛不算）多一个头目，赏金各算各的（每个 $${BOSS.pay} × 级别奖金）。` +
      `第二个的招和第一个不同：${Object.entries(BOSS_MOVE.twin)
        .map(([a, b]) => `${a} → ${b}`)
        .join('，')}。`,
    '',
    `每场一条整活规则：从 ${MUTATORS.length} 条里按周排，一届杯赛四场各不相同；第 ${MUTATOR.race + 1} 场是本周那条，奖金 × ${n(MUTATOR.prize, 2)}，其余场次不加钱。保安班不出 police。`,
    '',
    `逆行车 \`WRONG\`：开赛 ${WRONG.first} s 后，隔 ${WRONG.gap.join('–')} s 来一辆，前方最多 ${WRONG.most} 辆、相隔至少 ${WRONG.apart} m；` +
      `往前看 ${WRONG.look} m，遇到车和封路会换道。它顶掉一辆顺行车，路上的车不变多。`,
    '',
    ...head('僚机', '管多远 m', '领先 m', '旁边 m', '出手 ×', '别的'),
    ...HABITS.map((h, i) => {
      const more = [
        h.first === 'front' ? '先管前面的' : h.first === 'back' ? '先管后面的' : '',
        h.sway ? `左右晃 ${n(h.sway)} m` : '',
        h.avenge ? `谁打了玩家就追 ${h.avenge} m` : '',
        h.forage ? `捡前方 ${h.forage} m 内的武器` : '',
      ];
      const who = i ? C.ROSTER[i - 1].name : 'Mate';
      return row(who, h.near, n(h.lead), n(h.side), n(h.keen, 2), more.filter(Boolean).join('、') || '—');
    }),
    '',
  );
  return out;
}
