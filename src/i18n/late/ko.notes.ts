// The words of ./en.notes.ts; spread into ./ko.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: '다음 경기 후 날짜가 넘어갑니다',
  dayHeldWhy: '달력이 멈춰 있습니다. 경기 없이 지난 날이 너무 많습니다. 한 경기를 마치면 오늘 날짜로 맞춰집니다.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: '지금은 저장할 수 없어요. 새로고침하거나 게임을 닫으면 저장되지 않은 진행은 사라져요.',
  saveCopy: '진행은 저장됐지만 백업은 저장되지 않았어요.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo: '구매가 완료되지 않았어요. 혹시 결제가 됐다면 다음에 게임을 열거나 “구매 복원”을 누를 때 들어와요.',
  payBusy: '지난번 팩을 아직 처리하고 있어요. 이번에는 결제되지 않았어요. 잠시 후 다시 시도해 주세요.',
  payHeld: '상점에서 아직 이 구매를 확인하지 못해 아무것도 추가되지 않았어요. 게임을 열 때마다 다시 확인해요.',
};
