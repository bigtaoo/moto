// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './tr.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'Seviye ödülü',
  hat20: 'Baret',
  hat21: 'İkaz lambası',
  hat22: 'Defne çelengi',
  paint21: 'Teknik çizim',
  paint22: 'Isı haritası',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Sponsor ödülü',
  hat23: 'Bant rulosu',
  hat24: 'Göçük kask',
  hat25: 'Minik şemsiye',
  hat26: 'Erişte kasesi',
  hat27: 'Dev somun',
  hat28: 'Sünger küp',
  paint23: 'Koli Bandı',
  paint24: 'Göçük Krom',
  paint25: 'Küçük Yazılar',
  paint26: 'Sıcak Çorba',
  paint27: 'Paslı Cıvata',
  paint28: 'Yumuşak İniş',
  // G20: the looks only the league gives
  src_league: 'Lig ödülü',
  paint29: 'Taşınma Kolisi',
  paint30: 'Emniyet Şeridi',
  paint31: 'Sakızlı Sünger',
  paint32: 'Yanık Lastik',
  paint33: 'Oyuncak Tuğla',
  paint34: 'Çelik Kiriş',
  paint35: 'Ay Modülü',
  paint36: 'Kesme Elmas',
};
