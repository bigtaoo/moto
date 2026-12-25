import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Arsip',
  box: 'Peti uji',
  mods: 'Bengkel',
  research: 'Riset',
  sponsor: 'Sponsor',
  licence: 'Lisensi',
  gear: 'Perlengkapan',
  rally: 'Reli',
  crew: 'Kru',
  trophy: 'Ruang trofi',
  market: 'Pasar loak',
  train: 'Latihan',
  tower: 'Menara tabrak',
  league: 'Liga',
  hunt: 'Buruan',
  depts: 'Departemen',
  enter: 'Masuk',
  opened: 'Baru di lab:',
  // §3.3.210
  tour: 'Mulai di sini: {dept}',
  spend: 'Belanjakan di sini dulu:',
  // S217
  nextDoor: 'Pintu berikutnya: balapan {n}',
  // P12
  powBare: 'Modal semua orang',
  powWhy:
    'Serangan dan pertahanan saling menguatkan. Tiap baris menunjukkan tambahan rata-ratanya, dan jumlahnya sama dengan kekuatanmu.',
  // P15
  news: 'Yang baru',
  nwLab: 'Lab Tabrak sudah buka',
  nwOpen: 'Sudah terbuka untukmu',
  nwLater: 'Belum terbuka',
  nwRace: 'Buka di balapan {n}',
  nwLevel: 'Buka di level {n} Arsip',
  nwSeason: 'Buka di musim {n}',
  nwPaints: 'Cat baru',
  nwPaintsIs: 'Arsip memberi lebih banyak saat levelnya naik.',
  nwDareIs: 'Setelah balapan bebas atau harian, salin hasilmu dan tantang teman.',
  nwRides: 'Kendaraan baru',
  nwRidesIs: 'Ada di garasi kalau kelas lisensimu cukup.',
  nwArms: 'Senjata baru',
  nwArmsIs: 'Tergeletak di jalan kalau kelas lisensimu cukup.',
  nwRoads: 'Jalan baru',
  nwRoadsIs: 'Tiap kelas lisensi baru menambah satu ke musim.',
};
