import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Arşiv',
  box: 'Test kutuları',
  mods: 'Atölye',
  research: 'Araştırma',
  sponsor: 'Sponsorlar',
  licence: 'Lisans',
  gear: 'Depo',
  rally: 'Ralli',
  crew: 'Ekip',
  trophy: 'Kupa odası',
  market: 'Bit pazarı',
  train: 'Antrenman',
  tower: 'Çarpma kulesi',
  league: 'Lig',
  hunt: 'Ödüller',
  depts: 'Bölümler',
  enter: 'Gir',
  opened: 'Laboratuvarda yeni:',
  // §3.3.210
  tour: 'Buradan başla: {dept}',
  spend: 'Parayı önce buraya harca:',
  // S217
  nextDoor: 'Sonraki kapı: {n}. yarış',
  // P12
  powBare: 'Herkeste olan',
  powWhy:
    'Saldırı ve savunma birbirini güçlendirir. Her satır ortalama ne kattığını gösterir; hepsi birlikte gücünü verir.',
  // P15
  news: 'Yenilikler',
  nwLab: 'Çarpışma Lab. açıldı',
  nwOpen: 'Şimdiden açık olanlar',
  nwLater: 'Henüz açılmayanlar',
  nwRace: '{n}. yarışta açılır',
  nwLevel: 'Arşiv {n}. seviyeye gelince açılır',
  nwSeason: '{n}. sezonda açılır',
  nwPaints: 'Yeni boyalar',
  nwPaintsIs: 'Arşiv seviye atladıkça daha fazlasını verir.',
  nwDareIs: 'Serbest ya da günlük yarıştan sonra sonucunu kopyala, bir arkadaşına meydan oku.',
  nwRides: 'Yeni araçlar',
  nwRidesIs: 'Lisans sınıfın yetince garajda.',
  nwArms: 'Yeni silahlar',
  nwArmsIs: 'Lisans sınıfın yetince yolda durur.',
  nwRoads: 'Yeni yollar',
  nwRoadsIs: 'Her yeni lisans sınıfı sezona bir tane daha ekler.',
};
