// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'รถตัดหญ้า',
  ride7: 'รถเข็นกระเป๋า',
  ride8: 'เตียงโรงพยาบาล',
  ride9: 'รถบั๊มพ์',
  ride10: 'เป็ดเป่าลม',
  ride11: 'แท่นเลื่อนทดสอบ',
  blurb6: 'สี่เกียร์ ไม่มีฝาครอบใบมีด',
  blurb7: 'ยืมมาจากสนามบิน ไม่คืน',
  blurb8: 'หมดเวลาเยี่ยมแล้ว',
  blurb9: 'ยังมีเหรียญค้างอยู่ข้างใน',
  blurb10: 'ห้ามเข้าใกล้กระบองเพชร',
  blurb11: 'สร้างมาชนกำแพง ตอนนี้คุณขับ',
  // their knacks: the name, and what it does
  kn_mow: 'ช่องพ่นหญ้า',
  kn_mow_is: 'ใครจี้ท้ายจะโดนหญ้าพ่นใส่และช้าลง',
  kn_bags: 'กระเป๋าสำรอง',
  kn_bags_is: 'กระเป๋ารับแทนสามครั้ง แล้วหล่นไปขวางให้คนหลังสะดุด',
  kn_drip: 'สายน้ำเกลือ',
  kn_drip_is: 'ขี่ไปเรื่อย ๆ จะฟื้นพลังชีวิตทีละหนึ่งทุกไม่กี่วินาที',
  kn_bumper: 'วงยาง',
  kn_bumper_is: 'ใครแตะข้างคุณจะกระเด็นออกไป',
  kn_bounce: 'ลมเต็มตัว',
  kn_bounce_is: 'ชนรถแล้วเด้งข้ามไป จากนั้นต้องสูบลมใหม่',
  kn_launch: 'เครื่องดีดตัว',
  kn_launch_is: 'ล้มแล้วกลับมาเร็วเต็มที่ในพริบตา',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'คลาส {c}',
  rideTop: 'ตำนาน',
  // a rival fell over a suitcase the player dropped
  intoBag: 'สะดุดกระเป๋าของคุณ! +${n}',
};
