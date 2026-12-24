import type { ArchiveKey } from './en.archive';

export const WORDS: Record<ArchiveKey, string> = {
  // G04
  what: 'ダミーの記録。勝っても負けても、転んでも、毎レース書き足される。',
  first: 'レースに出よう。レベルが上がるたび、結果カードにごほうびが届く。',
  level: 'レベル {n}',
  xp: '{n} / {m} XP',
  gain: '+{n} XP',
  up: 'レベルアップ！',
  waits: '資料室にごほうびが {n} 個',
  claim: 'ごほうびを {n} 個受け取る',
  ahead: 'この先のごほうび',
  earn: '毎レース：完走 {a} XP、順位で最大 {b}、ノックダウン {c}、転倒 {d}。サブモードは半分。',
  free: '{name}が無料 ×{n}',
  cardsOf: '{name}のカード ×{n}',
  iron: '鉄の箱',
  safe: '金庫',
  cart: '次のカップ戦で{name}に試乗',
  mate: '{name}が一緒に走る ×{n}',
  slot: '4つ目のスポンサー契約枠',
  gear: '装備枠 +{n}',
  points: 'ためた特訓ポイント：{n}',
  title: 'クラッシュの伝説',
  got: 'ごほうび',
  // §3.3.210
  more: 'ほか{n}件',
};
