// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['Jalur ini milikku.', 'Harusnya ngerem!', 'Hei, itu jalurku!'], // Bumper
  ['Yuhuuu!', 'Ups! Maaf! Bohong!', 'Wah-wah-wah!'], // Wobbles
  ['Awas kau!', 'Sudah kubilang.', 'Aduh! Lagi?!'], // Dent
  ['Makasih anginnya!', 'Nempel terus!', 'Hei, curang!'], // Sticker
  ['Terlalu dekat!', 'Maaf! Maaf!', 'Kenapa aku?!'], // Nugget
  ['Sampai jumpa di finis!', 'Minggir!', 'Hati-hati catku!'], // Torque
  ['Ooh, punyaku!', 'Siapa nemu, dia punya!', 'Hei, aku yang nemu!'], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['Pelampung busa', 'PELAMPUNG BUSA!'],
    chicken: ['Ayam karet', 'AYAM KARET!'],
    cone: ['Kerucut lalu lintas', 'KERUCUT!'],
    foam: ['Pemadam api', 'PEMADAM API!'],
    // G17
    plunger: ['Pompa WC', 'POMPA WC!'],
    baguette: ['Roti baguette', 'ROTI BAGUETTE!'],
    hammer: ['Palu tiup', 'PALU TIUP!'],
    mop: ['Alat pel', 'ALAT PEL!'],
    sign: ['Rambu jalan', 'RAMBU JALAN!'],
  },
  took: '{name} MENGAMBIL SENJATAMU!',
  perk: {
    magnet: ['Lengan panjang', 'Mengambil senjata di jalan dari lebih jauh.'],
    two: ['Keranjang besar', 'Membawa satu senjata cadangan.'],
    swivel: ['Kursi putar', 'Pukulan mengenai lawan di kedua sisi.'],
    grip: ['Ban mantap', 'Oli dan jalan licin tak mengganggunya.'],
    rocket: ['Siram turbo', 'Pukulan keras terisi dua kali lebih cepat.'],
    heavy: ['Besi cor', 'Pukulannya mendorong lawan jauh lebih jauh.'],
  },
  cue: {
    cones: 'Awas kerucut!',
    oil: 'Awas oli!',
    buggy: 'SATPAM! Sini!',
    ice: 'Siap-siap tergelincir!',
    foam: 'Diam di situ!',
  },
};
