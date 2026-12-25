// The words of ./en.notes.ts; spread into ./ja.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: '次のレース後に日付が進みます',
  dayHeldWhy:
    'カレンダーは止まっています。レースをしない日が続きすぎました。1戦走り終えると、今日の日付に追いつきます。',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: '今はセーブできません。再読み込みしたりゲームを閉じたりすると、未保存の進行状況は失われます。',
  saveCopy: '進行状況は保存済みですが、バックアップは保存できていません。',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo: '購入できませんでした。もし代金が引かれていたら、次にゲームを開いたときか「購入を復元」で届きます。',
  payBusy: '前のパックを処理中です。今回は代金はかかっていません。少し待ってからもう一度お試しください。',
  payHeld:
    'ショップがまだこの購入を確認できていないため、アイテムは追加されていません。ゲームを開くたびにもう一度確認します。',
};
