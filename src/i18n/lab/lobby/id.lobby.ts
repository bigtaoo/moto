import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Arsip',
  box: 'Peti uji',
  mods: 'Bengkel',
  research: 'Riset',
  sponsor: 'Sponsor',
  licence: 'Lisensi',
  gear: 'Gudang alat',
  rally: 'Reli',
  crew: 'Kru',
  trophy: 'Ruang piala',
  market: 'Pasar loak',
  train: 'Latihan',
  tower: 'Menara uji',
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
};
