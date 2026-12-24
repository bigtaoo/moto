// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './vi.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'Thưởng cấp độ',
  hat20: 'Mũ bảo hộ',
  hat21: 'Đèn cảnh báo',
  hat22: 'Vòng nguyệt quế',
  paint21: 'Bản thiết kế',
  paint22: 'Bản đồ nhiệt',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Thưởng tài trợ',
  hat23: 'Cuộn băng dính',
  hat24: 'Mũ bảo hiểm móp',
  hat25: 'Ô tí hon',
  hat26: 'Tô mì',
  hat27: 'Đai ốc khổng lồ',
  hat28: 'Khối mút',
  paint23: 'Băng dính vải',
  paint24: 'Crôm móp',
  paint25: 'Chữ li ti',
  paint26: 'Nước lèo nóng',
  paint27: 'Bu lông gỉ',
  paint28: 'Đáp êm',
  // G20: the looks only the league gives
  src_league: 'Thưởng giải đấu',
  paint29: 'Thùng dọn nhà',
  paint30: 'Băng cảnh báo',
  paint31: 'Mút kẹo cao su',
  paint32: 'Cao su cháy',
  paint33: 'Khối đồ chơi',
  paint34: 'Dầm thép',
  paint35: 'Tàu đáp mặt trăng',
  paint36: 'Kim cương cắt',
};
