import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: '档案室',
  box: '试验箱',
  mods: '改装间',
  research: '研究部',
  sponsor: '赞助部',
  licence: '执照',
  gear: '装备库',
  rally: '拉力赛',
  crew: '车队',
  trophy: '陈列室',
  market: '跳蚤市场',
  train: '特训场',
  tower: '耐撞塔',
  league: '联赛',
  hunt: '悬赏',
  depts: '部门',
  enter: '进去看看',
  opened: '试验所新开：',
  // §3.3.210
  tour: '先看这里：{dept}',
  spend: '钱先花在这：',
  // S217
  nextDoor: '下一扇门：第 {n} 场',
  // P12
  powBare: '人人都有的底子',
  powWhy: '攻击和防御会互相放大。每一行是它平均带来的战力，加起来正好是你的战力。',
};
