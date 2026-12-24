// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './pl.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'Nagroda za poziom',
  hat20: 'Kask budowlany',
  hat21: 'Kogut ostrzegawczy',
  hat22: 'Wieniec laurowy',
  paint21: 'Plan techniczny',
  paint22: 'Mapa ciepła',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Nagroda sponsora',
  hat23: 'Rolka taśmy',
  hat24: 'Wgnieciony kask',
  hat25: 'Parasolka',
  hat26: 'Miska makaronu',
  hat27: 'Wielka nakrętka',
  hat28: 'Kostka z gąbki',
  paint23: 'Taśma naprawcza',
  paint24: 'Wgnieciony chrom',
  paint25: 'Drobny druk',
  paint26: 'Gorący bulion',
  paint27: 'Zardzewiała śruba',
  paint28: 'Miękkie lądowanie',
  // G20: the looks only the league gives
  src_league: 'Nagroda ligi',
  paint29: 'Karton z przeprowadzki',
  paint30: 'Taśma ostrzegawcza',
  paint31: 'Balonowa pianka',
  paint32: 'Spalona guma',
  paint33: 'Klocek',
  paint34: 'Stalowa belka',
  paint35: 'Lądownik',
  paint36: 'Szlifowany diament',
};
