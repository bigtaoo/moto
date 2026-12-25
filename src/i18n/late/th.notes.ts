// The words of ./en.notes.ts; spread into ./th.late.ts, same chunk.
import type { NOTES_EN } from './en.notes';

export const NOTES: Record<keyof typeof NOTES_EN, string> = {
  // X04: the clock held for want of a race (src/clock.ts), on the title and on the pages of the day
  dayHeld: 'วันใหม่จะมาหลังแข่งสนามหน้า',
  dayHeldWhy: 'ปฏิทินหยุดรออยู่ เพราะผ่านไปหลายวันโดยไม่ได้แข่ง แข่งให้จบหนึ่งสนาม แล้ววันที่จะตามมาทันวันนี้',

  // X01: a save that did not go through (src/view/saveNote.ts)
  saveLost: 'ตอนนี้บันทึกไม่ได้ ถ้าโหลดใหม่หรือปิดเกม ความคืบหน้าที่ยังไม่ได้บันทึกจะหายไป',
  saveCopy: 'บันทึกความคืบหน้าแล้ว แต่สำเนาสำรองยังไม่ได้บันทึก',

  // P07: a purchase that gave nothing (src/view/storePage.ts): was it charged, and will it come
  payNo: 'การซื้อไม่สำเร็จ หากมีการหักเงินไปแล้ว ของจะเข้ามาเมื่อเปิดเกมครั้งถัดไปหรือแตะ “กู้คืนการซื้อ”',
  payBusy: 'แพ็กก่อนหน้ายังดำเนินการอยู่ ครั้งนี้ไม่มีการหักเงิน โปรดลองอีกครั้งในอีกสักครู่',
  payHeld: 'ร้านค้ายังไม่ยืนยันการซื้อนี้ จึงยังไม่มีการเพิ่มของ เกมจะตรวจสอบอีกครั้งทุกครั้งที่เปิด',
};
