import type { BoxKey } from './en.box';

export const WORDS: Record<BoxKey, string> = {
  // G05
  what: 'どの箱にも中身は3つ。もらえるのは1つだけ。',
  first: '届いている箱を開けよう。',
  paper: '段ボール箱',
  iron: '鉄の箱',
  safe: '金庫',
  pick: '1つ選ぼう',
  all: '3つとももらう',
  got: '手に入れたもの',
  open: '開ける',
  next: '次の箱（{n}）',
  ready: '未開封の箱：{n}',
  left: '次の箱まであと{n}レース',
  how: '箱の手に入れ方',
  byRaces: '{n}レースごと。カップ以外は少なめに計算。',
  byCup: 'カップで3位以内',
  byTitle: 'シーズン優勝',
  mine: '使用中',
  soon: '次に解放',
  // P12
  odds: '出現確率',
  oddsNow: '今のあなたの実際の確率です。進み具合で変わります。',
  whose: '誰のカードか',
  pity: '次のダンボール箱{n}個以内に、「{name}」のカードが必ず出ます。',
  pitySure: '次のダンボール箱には「{name}」のカードが必ず入っています。',
  quality: '装備の品質',
  eachSlot: '{n}か所の部位：それぞれ{p}',
  eachSet: '{n}種類のセット：それぞれ{p}',
  // §3.3.273
  rideFit: '星{n}がついた。乗り物が打たれ強くなった。',
  armFit: '星{n}がついた。一撃が重くなった。',
};
