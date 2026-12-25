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
  // P15
  news: 'Có gì mới',
  nwLab: 'Viện va chạm đã mở',
  nwOpen: 'Đã mở cho bạn',
  nwLater: 'Chưa mở',
  nwRace: 'Mở ở cuộc đua {n}',
  nwLevel: 'Mở khi Lưu trữ đạt cấp {n}',
  nwSeason: 'Mở ở mùa {n}',
  nwPaints: 'Màu sơn mới',
  nwPaintsIs: 'Lưu trữ tặng thêm khi lên cấp.',
  nwDareIs: 'Sau đua tự do hoặc cuộc đua hôm nay, sao chép kết quả để thách bạn bè.',
  nwRides: 'Phương tiện mới',
  nwRidesIs: 'Có trong gara khi hạng bằng lái đủ cao.',
  nwArms: 'Vũ khí mới',
  nwArmsIs: 'Nằm trên đường khi hạng bằng lái đủ cao.',
  nwRoads: 'Đường đua mới',
  nwRoadsIs: 'Mỗi hạng bằng lái mới thêm một đường vào mùa giải.',
};
