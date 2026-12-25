// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Máy cắt cỏ',
  ride7: 'Xe đẩy hành lý',
  ride8: 'Giường bệnh',
  ride9: 'Xe điện đụng',
  ride10: 'Vịt phao',
  ride11: 'Xe trượt thử nghiệm',
  blurb6: 'Bốn số, không có chắn lưỡi.',
  blurb7: 'Mượn của sân bay. Mãi mãi.',
  blurb8: 'Hết giờ thăm bệnh.',
  blurb9: 'Vẫn còn kẹt một đồng xu.',
  blurb10: 'Tránh xa xương rồng.',
  blurb11: 'Làm ra để đâm một bức tường. Bạn lái.',
  // their knacks: the name, and what it does
  kn_mow: 'Cửa xả cỏ',
  kn_mow_is: 'Ai bám sát sau bạn sẽ ăn cỏ và chậm lại.',
  kn_bags: 'Vali dự phòng',
  kn_bags_is: 'Vali đỡ thay ba đòn, rơi xuống và làm người sau vấp ngã.',
  kn_drip: 'Bình truyền',
  kn_drip_is: 'Cứ vài giây chạy xe lại hồi một máu.',
  kn_bumper: 'Vành cao su',
  kn_bumper_is: 'Ai chạm vào sườn bạn sẽ bị hất văng.',
  kn_bounce: 'Căng hơi',
  kn_bounce_is: 'Đâm vào ô tô thì nảy qua nóc, rồi phải bơm lại.',
  kn_launch: 'Máy phóng',
  kn_launch_is: 'Ngã xong là lấy lại tốc độ ngay.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'hạng {c}',
  rideTop: 'Huyền thoại',
  // a rival fell over a suitcase the player dropped
  intoBag: 'VẤP HÀNH LÝ CỦA BẠN! +${n}',
};
