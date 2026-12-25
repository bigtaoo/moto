// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: '割草机',
  ride7: '行李推车',
  ride8: '病床',
  ride9: '碰碰车',
  ride10: '充气鸭',
  ride11: '试验滑车',
  blurb6: '四个挡，没有刀片护罩。',
  blurb7: '从机场借的，不打算还。',
  blurb8: '探视时间结束了。',
  blurb9: '里面还卡着一枚硬币。',
  blurb10: '请远离仙人掌。',
  blurb11: '本来只为撞一堵墙。现在归你开。',
  // their knacks: the name, and what it does
  kn_mow: '侧排草口',
  kn_mow_is: '贴在你身后的人会吃一嘴草，越跑越慢。',
  kn_bags: '备用行李箱',
  kn_bags_is: '替你挡三下，掉在地上还会绊倒后面的人。',
  kn_drip: '吊瓶',
  kn_drip_is: '骑着骑着，每隔几秒回一点体力。',
  kn_bumper: '橡胶圈',
  kn_bumper_is: '从侧面碰到你的人会被弹飞。',
  kn_bounce: '充满了气',
  kn_bounce_is: '撞上汽车会从上面弹过去，之后要重新打气。',
  kn_launch: '弹射',
  kn_launch_is: '摔倒以后，一下子就回到高速。',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: '{c} 档',
  rideTop: '传奇档',
  // a rival fell over a suitcase the player dropped
  intoBag: '被你的行李绊倒了！+${n}',
};
