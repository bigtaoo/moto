// The words of ./en.notes.ts; spread into ./zh.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: '再跑一场，日期才会往前走',
  dayHeldWhy: '日历停住了：太多天没有比赛。跑完一场，它就会追上今天。',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: '进度暂时存不上。现在刷新或关掉游戏，还没存上的进度会丢。',
  saveCopy: '进度存上了，但备份没存上。',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo: '没有买成。万一已经扣了钱，下次打开游戏或点“恢复购买”，东西就会到。',
  payBusy: '上一包还在处理，这次没有扣钱。请稍后再试。',
  payHeld: '商店还没确认这笔购买，东西先没加上。每次打开游戏都会再查一次，确认了就给你补上。',
};
