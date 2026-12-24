// G18a: the balance table's part on the licence classes' roads and rules (src/sim/roads.ts, puddles.ts).

import * as C from '../../src/sim/config';
import { CLASS_NAMES } from '../../scripts/grow/model';
import { DIVISIONS } from '../../src/sim/ladder';
import { PUDDLE } from '../../src/sim/puddles';
import { CLASS_ROADS, CLASS_RULES, NEW_ROADS, NIGHT, ROAD_HAZARD } from '../../src/sim/roads';

/** The lines of the section. `row`, `head` and `n` are gen-balance's. */
export function roadTables(
  row: (...c: (string | number)[]) => string,
  head: (...c: string[]) => string[],
  n: (x: number, d?: number) => string,
): string[] {
  const all = [...DIVISIONS, ...NEW_ROADS];
  const { lift, cart } = ROAD_HAZARD;
  const out = [
    '## 执照档的路和规则（G18a）',
    '',
    '路按档换，难度（对手、车流、奖金）仍跟着级别的格子走。被挤出去的路留在自选赛。规则只在杯赛和保安班里有。',
    '',
    ...head('档', ...DIVISIONS.map((_, i) => `第 ${i + 1} 格`), '规则'),
  ];
  CLASS_ROADS.forEach((ids, i) => {
    const r = CLASS_RULES[i];
    const rules = [r.rain ? '雨天积水' : '', r.night ? '夜战' : ''].filter(Boolean).join('、');
    out.push(row(CLASS_NAMES[i], ...ids.map((id) => all[id].name), rules || '—'));
  });
  out.push('', ...head('新路', '场景', '坡道', '施工', '近道'));
  for (const r of NEW_ROADS) out.push(row(r.name, r.env, r.ramps, r.works, r.cuts));
  out.push(
    '',
    `港口的叉车：每场 ${lift.count} 辆，来回 ${n(lift.roam)} m，${n(lift.speed)} m/s，撞上就摔。` +
      `停车场的推车：每场 ${cart.count} 串、每串 ${cart.n} 辆，${n(cart.speed)} m/s，撞上被推 ${n(cart.push)} m/s、车速 × ${n(cart.slow)}，不会直接摔。`,
    '',
    `雨天积水 \`PUDDLE\`：每 ${PUDDLE.every} m 一片（从全程 ${n(PUDDLE.from * 100)}% 到 ${n(PUDDLE.to * 100)}%），宽 ${PUDDLE.w.map((x) => n(x)).join('–')} m、长 ${PUDDLE.len.join('–')} m；` +
      `水里操控 × ${n(PUDDLE.grip)}，横移超过 ${n(PUDDLE.side)} m/s 连着 ${PUDDLE.hold} 拍（${n(PUDDLE.hold / C.TICK_HZ)} s）就摔，车速低于 ${PUDDLE.minSpeed} m/s 不会。`,
    '',
    `夜战 \`NIGHT\`：开赛 ${NIGHT.openAt} s 起混混成对埋伏，爬起来 ${NIGHT.settle} s 后可能有下一对；` +
      `比玩家快 ${n(NIGHT.top)} m/s，hp ${NIGHT.hp}，伤害 × ${n(NIGHT.hit)}，都带球棒；对手里每 ${NIGHT.armed} 个有 1 个从起跑就带球棒。`,
    '',
  );
  return out;
}
