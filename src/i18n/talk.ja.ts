// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['この車線はいただき。', 'ブレーキ踏めよ！', 'おい、俺の車線だ！'], // Bumper
  ['わーい！', 'おっと！ごめん！うそ！', 'うわわわ！'], // Wobbles
  ['覚えてろよ！', '言っただろ。', 'いてっ！またか！？'], // Dent
  ['風よけありがと！', 'ぴったりくっつくよ！', 'ずるいぞ！'], // Sticker
  ['近い！近いって！', 'ごめん！ごめん！', 'なんで僕！？'], // Nugget
  ['ゴールで会おう！', 'どけどけ！', '塗装に気をつけろ！'], // Torque
  ['お、いただき！', '拾った者勝ち！', 'それ僕が見つけたのに！'], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['プールヌードル', 'プールヌードル！'],
    chicken: ['ゴムチキン', 'ゴムチキン！'],
    cone: ['カラーコーン', 'カラーコーン！'],
    foam: ['消火器', '消火器！'],
    // G17
    plunger: ['ラバーカップ', 'ラバーカップ！'],
    baguette: ['フランスパン', 'フランスパン！'],
    hammer: ['ピコピコハンマー', 'ピコピコハンマー！'],
    mop: ['モップ', 'モップ！'],
    sign: ['道路標識', '道路標識！'],
  },
  took: '{name}に武器を奪われた！',
  perk: {
    magnet: ['長い腕', '道の武器を遠くから拾える。'],
    two: ['大きなカゴ', '武器をもう一つ持てる。一つ目がなくなると持ち替える。'],
    swivel: ['回転シート', '左右どちらの相手にも攻撃が当たる。'],
    grip: ['安心タイヤ', 'オイルや滑る路面でも乱れない。'],
    rocket: ['ターボ水洗', '溜め攻撃が2倍速く溜まる。'],
    heavy: ['鋳鉄', '攻撃で相手をもっと遠くへ押し出す。'],
  },
  cue: {
    cones: 'コーン、いくぞ！',
    oil: 'オイルに注意！',
    buggy: '警備員！こっちだ！',
    ice: '凍えちまえ！',
    foam: '動くな！',
  },
};
