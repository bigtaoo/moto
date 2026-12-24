// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './id.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'Hadiah level',
  hat20: 'Helm proyek',
  hat21: 'Lampu peringatan',
  hat22: 'Mahkota laurel',
  paint21: 'Cetak biru',
  paint22: 'Peta panas',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Hadiah sponsor',
  hat23: 'Gulungan lakban',
  hat24: 'Helm penyok',
  hat25: 'Payung mini',
  hat26: 'Mangkuk mi',
  hat27: 'Mur raksasa',
  hat28: 'Kubus busa',
  paint23: 'Lakban',
  paint24: 'Krom Penyok',
  paint25: 'Huruf Kecil',
  paint26: 'Kuah Panas',
  paint27: 'Baut Karatan',
  paint28: 'Mendarat Empuk',
  // G20: the looks only the league gives
  src_league: 'Hadiah liga',
  paint29: 'Kardus Pindahan',
  paint30: 'Pita Pembatas',
  paint31: 'Busa Permen Karet',
  paint32: 'Karet Gosong',
  paint33: 'Balok Mainan',
  paint34: 'Balok Baja',
  paint35: 'Pendarat Bulan',
  paint36: 'Berlian Asah',
};
