import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Lưu trữ',
  box: 'Thùng thử',
  mods: 'Xưởng độ',
  research: 'Nghiên cứu',
  sponsor: 'Tài trợ',
  licence: 'Bằng lái',
  gear: 'Kho đồ',
  rally: 'Rally',
  crew: 'Đội xe',
  trophy: 'Phòng cúp',
  market: 'Chợ trời',
  train: 'Tập luyện',
  tower: 'Tháp va chạm',
  league: 'Giải đấu',
  hunt: 'Truy nã',
  depts: 'Phòng ban',
  enter: 'Vào',
  opened: 'Mới ở viện:',
  // §3.3.210
  tour: 'Bắt đầu ở đây: {dept}',
  spend: 'Nên tiêu vào đây trước:',
  // S217
  nextDoor: 'Cửa tiếp theo: cuộc đua {n}',
  // P12
  powBare: 'Phần ai cũng có',
  powWhy:
    'Tấn công và phòng thủ làm nhau mạnh thêm. Mỗi dòng là phần nó góp trung bình, cộng lại đúng bằng lực chiến của bạn.',
};
