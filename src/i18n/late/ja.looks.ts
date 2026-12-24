// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './ja.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'レベル報酬',
  hat20: '安全ヘルメット',
  hat21: '回転灯',
  hat22: '月桂冠',
  paint21: '設計図',
  paint22: 'ヒートマップ',
  // G08: the looks only a sponsor gives
  src_sponsor: 'スポンサー報酬',
  hat23: 'テープのロール',
  hat24: 'へこんだヘルメット',
  hat25: 'ちいさな傘',
  hat26: 'どんぶり麺',
  hat27: '巨大ナット',
  hat28: 'スポンジキューブ',
  paint23: 'ガムテープ',
  paint24: 'へこみクローム',
  paint25: '小さい文字',
  paint26: '熱々スープ',
  paint27: 'さびたボルト',
  paint28: 'ふんわり着地',
  // G20: the looks only the league gives
  src_league: 'リーグ賞品',
  paint29: '引っ越し箱',
  paint30: '立入禁止テープ',
  paint31: '風船ガムスポンジ',
  paint32: '焦げたゴム',
  paint33: 'おもちゃブロック',
  paint34: '鉄骨',
  paint35: '月着陸船',
  paint36: 'カットダイヤ',
};
