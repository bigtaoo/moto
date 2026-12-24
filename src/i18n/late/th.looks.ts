// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './th.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'รางวัลเลเวล',
  hat20: 'หมวกนิรภัย',
  hat21: 'ไฟเตือน',
  hat22: 'มงกุฎใบลอเรล',
  paint21: 'พิมพ์เขียว',
  paint22: 'แผนที่ความร้อน',
  // G08: the looks only a sponsor gives
  src_sponsor: 'รางวัลสปอนเซอร์',
  hat23: 'ม้วนเทป',
  hat24: 'หมวกกันน็อกบุบ',
  hat25: 'ร่มจิ๋ว',
  hat26: 'ชามบะหมี่',
  hat27: 'น็อตยักษ์',
  hat28: 'ก้อนโฟม',
  paint23: 'เทปกาวผ้า',
  paint24: 'โครเมียมบุบ',
  paint25: 'ตัวหนังสือจิ๋ว',
  paint26: 'น้ำซุปร้อน',
  paint27: 'น็อตขึ้นสนิม',
  paint28: 'ลงพื้นนุ่มๆ',
  // G20: the looks only the league gives
  src_league: 'รางวัลลีก',
  paint29: 'ลังย้ายบ้าน',
  paint30: 'เทปกั้นเขต',
  paint31: 'โฟมหมากฝรั่ง',
  paint32: 'ยางไหม้',
  paint33: 'ตัวต่อของเล่น',
  paint34: 'คานเหล็ก',
  paint35: 'ยานลงดวงจันทร์',
  paint36: 'เพชรเจียระไน',
};
