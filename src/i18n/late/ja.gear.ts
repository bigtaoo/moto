// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: '芝刈り機',
  ride7: '手荷物カート',
  ride8: '病院のベッド',
  ride9: 'バンパーカー',
  ride10: '空気アヒル',
  ride11: '実験ソリ',
  blurb6: '4段変速、刃のカバーなし。',
  blurb7: '空港から借りた。返す予定はない。',
  blurb8: '面会時間は終わりました。',
  blurb9: 'まだコインが入っている。',
  blurb10: 'サボテン厳禁。',
  blurb11: '壁にぶつけるための台。運転はきみ。',
  // their knacks: the name, and what it does
  kn_mow: '横の排出口',
  kn_mow_is: '真後ろにつく相手は草まみれになって減速する。',
  kn_bags: '予備のスーツケース',
  kn_bags_is: '3回までスーツケースが身代わり。落ちて後ろの相手を転ばせる。',
  kn_drip: '点滴',
  kn_drip_is: '走っていると数秒ごとに体力が1戻る。',
  kn_bumper: 'ゴムの輪',
  kn_bumper_is: '横から触れた相手をはじき飛ばす。',
  kn_bounce: '空気満タン',
  kn_bounce_is: '車にぶつかると上を跳び越える。そのあと空気を入れ直す。',
  kn_launch: 'カタパルト',
  kn_launch_is: '転んでもすぐに最高速へ戻る。',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: '{c}級',
  rideTop: 'レジェンド',
  // a rival fell over a suitcase the player dropped
  intoBag: '荷物で転ばせた！+${n}',
};
