// The words of ./en.notes.ts; spread into ./vi.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'Ngày mới sau chặng đua tới',
  dayHeldWhy: 'Lịch đang chờ: đã quá nhiều ngày không đua. Hoàn thành một chặng là lịch theo kịp hôm nay.',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'Hiện không lưu được. Nếu tải lại hoặc đóng game, bạn sẽ mất phần tiến trình chưa lưu.',
  saveCopy: 'Tiến trình đã lưu, nhưng bản sao lưu thì chưa.',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo:
    'Giao dịch chưa thành công. Nếu bạn vẫn bị trừ tiền, món đồ sẽ đến khi bạn mở lại game hoặc bấm “Khôi phục giao dịch”.',
  payBusy: 'Gói trước vẫn đang được xử lý. Lần này bạn không bị trừ tiền. Hãy thử lại sau ít phút.',
  payHeld: 'Cửa hàng chưa xác nhận giao dịch này nên chưa có gì được thêm. Game sẽ kiểm tra lại mỗi khi bạn mở.',
};
