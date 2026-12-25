// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Çim Biçme Makinesi',
  ride7: 'Bagaj Arabası',
  ride8: 'Hastane Yatağı',
  ride9: 'Çarpışan Araba',
  ride10: 'Şişme Ördek',
  ride11: 'Test Kızağı',
  blurb6: 'Dört vites, bıçak koruması yok.',
  blurb7: 'Havaalanından ödünç. Sonsuza dek.',
  blurb8: 'Ziyaret saati bitti.',
  blurb9: 'İçinde hâlâ jeton var.',
  blurb10: 'Kaktüslerden uzak tutun.',
  blurb11: 'Tek bir duvar için yapıldı. Direksiyon sende.',
  // their knacks: the name, and what it does
  kn_mow: 'Yan atık ağzı',
  kn_mow_is: 'Dibinden gelen ot yer ve yavaşlar.',
  kn_bags: 'Yedek bavullar',
  kn_bags_is: 'Üç darbeyi bavul karşılar. Düşer, arkadakini de düşürür.',
  kn_drip: 'Serum',
  kn_drip_is: 'Sürerken birkaç saniyede bir can verir.',
  kn_bumper: 'Lastik halka',
  kn_bumper_is: 'Yandan sana değen savrulur.',
  kn_bounce: 'Hava dolu',
  kn_bounce_is: 'Arabaya çarpınca üstünden seker, sonra yeniden şişer.',
  kn_launch: 'Mancınık',
  kn_launch_is: 'Düştükten sonra anında hızını toplar.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: '{c} sınıfı',
  rideTop: 'Efsane',
  // a rival fell over a suitcase the player dropped
  intoBag: 'BAGAJINA TAKILDI! +${n}',
};
