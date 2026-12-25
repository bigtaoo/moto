// What the game says when something did not go as it should: the clock held, a save not kept, a purchase that gave
// nothing. Its own file (P07) because the late table is at its 500 lines; spread into ./en.late.ts, same chunk.
export const NOTES_EN = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'A new day comes after your next race',
  dayHeldWhy: 'The calendar is waiting: too many days went by without a race. Finish one and it catches up with today.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Saving isn’t working right now. If you reload or close the game, unsaved progress is lost.',
  saveCopy: 'Your progress is saved, but its backup copy isn’t.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'The purchase didn’t go through. If you were charged anyway, it arrives the next time you open the game or tap “Restore purchases”.',
  payBusy: 'Your last pack is still being processed. You weren’t charged this time. Please try again in a bit.',
  payHeld:
    'The store hasn’t confirmed this purchase yet, so nothing was added. The game checks again each time you open it.',
};
