// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['Bu şerit artık benim.', 'Fren yapsaydın!', 'Hey, benim şeridim!'], // Bumper
  ['Yuuhuu!', 'Hop! Pardon! Şaka!', 'Vay-vay-vay!'], // Wobbles
  ['Bunu ödeyeceksin!', 'Demiştim.', 'Ay! Yine mi?!'], // Dent
  ['Rüzgâr için sağ ol!', 'Sana yapıştım!', 'Hey, haksızlık!'], // Sticker
  ['Çok yakın! Çok yakın!', 'Pardon! Pardon!', 'Neden ben?!'], // Nugget
  ['Bitişte görüşürüz!', 'Çekil yolumdan!', 'Boyama dikkat!'], // Torque
  ['Ooo, benim!', 'Bulan alır!', 'Hey, onu ben buldum!'], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['Havuz makarnası', 'HAVUZ MAKARNASI!'],
    chicken: ['Lastik tavuk', 'LASTİK TAVUK!'],
    cone: ['Trafik konisi', 'TRAFİK KONİSİ!'],
    foam: ['Yangın söndürücü', 'YANGIN SÖNDÜRÜCÜ!'],
    // G17
    plunger: ['Lavabo pompası', 'LAVABO POMPASI!'],
    baguette: ['Baget', 'BAGET!'],
    hammer: ['Şişme çekiç', 'ŞİŞME ÇEKİÇ!'],
    mop: ['Paspas', 'PASPAS!'],
    sign: ['Trafik levhası', 'TRAFİK LEVHASI!'],
  },
  took: '{name} SİLAHINI KAPTI!',
  perk: {
    magnet: ['Uzun kollar', 'Yoldaki silahları daha uzaktan alır.'],
    two: ['Büyük sepet', 'Yedek bir silah daha taşır.'],
    swivel: ['Döner koltuk', 'Darbe iki yandaki rakiplere de ulaşır.'],
    grip: ['Sağlam lastikler', 'Yağ ve kaygan zemin onu etkilemez.'],
    rocket: ['Turbo sifon', 'Güçlü yumruk iki kat hızlı dolar.'],
    heavy: ['Dökme demir', 'Darbeleri rakipleri çok daha uzağa iter.'],
  },
  cue: {
    cones: 'Koniler geliyor!',
    oil: 'Yağa dikkat!',
    buggy: 'GÜVENLİK! Buraya!',
    ice: 'Kayacaksın!',
    foam: 'Kıpırdama!',
  },
};
