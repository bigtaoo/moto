// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Mesin Pemotong Rumput',
  ride7: 'Troli Bagasi',
  ride8: 'Ranjang Rumah Sakit',
  ride9: 'Bom-Bom Car',
  ride10: 'Bebek Tiup',
  ride11: 'Kereta Uji',
  blurb6: 'Empat gigi, tanpa pelindung pisau.',
  blurb7: 'Pinjaman bandara. Selamanya.',
  blurb8: 'Jam besuk sudah habis.',
  blurb9: 'Masih ada koin di dalamnya.',
  blurb10: 'Jauhkan dari kaktus.',
  blurb11: 'Dibuat untuk satu tembok. Kamu yang nyetir.',
  // their knacks: the name, and what it does
  kn_mow: 'Corong samping',
  kn_mow_is: 'Yang menempel di belakangmu makan rumput dan melambat.',
  kn_bags: 'Koper cadangan',
  kn_bags_is: 'Tiga pukulan ditahan koper. Kopernya jatuh dan menjegal yang di belakang.',
  kn_drip: 'Infus',
  kn_drip_is: 'Memulihkan satu nyawa tiap beberapa detik.',
  kn_bumper: 'Ban karet',
  kn_bumper_is: 'Yang menyentuh sampingmu terpental.',
  kn_bounce: 'Penuh angin',
  kn_bounce_is: 'Menabrak mobil malah memantul melewatinya, lalu dipompa lagi.',
  kn_launch: 'Ketapel',
  kn_launch_is: 'Langsung kencang lagi setelah jatuh.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'kelas {c}',
  rideTop: 'Legenda',
  // a rival fell over a suitcase the player dropped
  intoBag: 'TERSANDUNG KOPERMU! +${n}',
};
