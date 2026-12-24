import type { TrophyKey } from './en.trophy';

export const WORDS: Record<TrophyKey, string> = {
  // G14
  what: '乗った回数もカップの順位も、転んだ回数まで、ぜんぶここに残る。',
  first: '走るだけでいい。棚は勝手に埋まっていく。',
  level: 'レベル {n}',
  points: '{n} / {m} ポイント',
  bonus: 'レース賞金 +{a}%、衝突データ +{b}%',
  shelf: '10レベルごとにトロフィー1つ',
  back: 'これまでのレースもカウント済み',
  backAll: '熟練度レベル {a}、メダル {b}、実績ランク {c}',
  take: '{n} を受け取る',
  took: 'さかのぼり分 {n}',
  rideHow: '1レースごとに乗り物の熟練度が1増える。1レベルにつき {n}。',
  weaponHow: 'ゴール時に持っている武器に、そのレースのKOがすべて入る。1レベルにつき {n}。',
  roads: 'カップのメダル',
  m1: 'カップ3位以内',
  m2: 'カップ優勝',
  m3: '最終レースの転倒{n}回以内でカップ優勝',
  titles: 'シーズン優勝',
  days: '連続日数',
  book: '図鑑を開く',
  up: '陳列室 レベル {n}',
  trophy: '棚に新しいトロフィー！',
  waits: '陳列室でさかのぼり分を受け取れる',
};
