// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['Làn này của tôi.', 'Phải phanh chứ!', 'Này, làn của tôi!'], // Bumper
  ['Yeee!', 'Úi! Xin lỗi! Đùa đấy!', 'Ối ối ối!'], // Wobbles
  ['Cứ chờ đấy!', 'Đã bảo mà.', 'Ui! Lại nữa à?!'], // Dent
  ['Cảm ơn đã cản gió!', 'Bám theo rồi!', 'Này, chơi xấu!'], // Sticker
  ['Gần quá! Gần quá!', 'Xin lỗi! Xin lỗi!', 'Sao lại là tôi?!'], // Nugget
  ['Hẹn gặp ở đích!', 'Tránh ra!', 'Coi chừng lớp sơn!'], // Torque
  ['Ồ, của tôi!', 'Ai nhặt được là của người đó!', 'Này, tôi thấy trước!'], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['Phao xốp', 'PHAO XỐP!'],
    chicken: ['Gà cao su', 'GÀ CAO SU!'],
    cone: ['Cọc tiêu', 'CỌC TIÊU!'],
    foam: ['Bình cứu hỏa', 'BÌNH CỨU HỎA!'],
    // G17
    plunger: ['Cây thụt bồn cầu', 'CÂY THỤT BỒN CẦU!'],
    baguette: ['Bánh mì baguette', 'BÁNH MÌ BAGUETTE!'],
    hammer: ['Búa hơi', 'BÚA HƠI!'],
    mop: ['Cây lau nhà', 'CÂY LAU NHÀ!'],
    sign: ['Biển báo', 'BIỂN BÁO!'],
  },
  took: '{name} LẤY MẤT VŨ KHÍ!',
  perk: {
    magnet: ['Tay dài', 'Nhặt vũ khí trên đường từ xa hơn.'],
    two: ['Giỏ lớn', 'Mang thêm một vũ khí dự phòng.'],
    swivel: ['Ghế xoay', 'Đòn đánh trúng đối thủ ở cả hai bên.'],
    grip: ['Lốp chắc', 'Dầu và đường trơn không làm khó được nó.'],
    rocket: ['Xả turbo', 'Đòn mạnh tích nhanh gấp đôi.'],
    heavy: ['Gang đúc', 'Đòn đánh đẩy đối thủ xa hơn nhiều.'],
  },
  cue: {
    cones: 'Cọc tiêu đây!',
    oil: 'Coi chừng dầu!',
    buggy: 'BẢO VỆ! Bên này!',
    ice: 'Trượt đi nào!',
    foam: 'Đứng yên!',
  },
};
