import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Archivio',
  box: 'Casse',
  mods: 'Officina',
  research: 'Ricerca',
  sponsor: 'Sponsor',
  licence: 'Licenza',
  gear: 'Armeria',
  rally: 'Rally',
  crew: 'Squadra',
  trophy: 'Trofei',
  market: 'Mercatino',
  train: 'Allenamento',
  tower: 'Torre crash',
  league: 'Lega',
  hunt: 'Taglie',
  depts: 'Reparti',
  enter: 'Entra',
  opened: 'Novità al Crash Lab:',
  // §3.3.210
  tour: 'Comincia da qui: {dept}',
  spend: 'Spendi prima qui:',
  // S217
  nextDoor: 'Prossima porta: gara {n}',
  // P12
  powBare: 'Quello che hanno tutti',
  powWhy:
    'Attacco e difesa si rafforzano a vicenda. Ogni riga mostra quanto aggiunge in media; tutte insieme fanno la tua potenza.',
  // P15
  news: 'Novità',
  nwLab: 'È arrivato il Crash Lab',
  nwOpen: 'Già aperto per te',
  nwLater: 'Ancora da aprire',
  nwRace: 'Apre alla gara {n}',
  nwLevel: 'Apre al livello {n} dell’Archivio',
  nwSeason: 'Apre alla stagione {n}',
  nwPaints: 'Vernici nuove',
  nwPaintsIs: 'L’Archivio ne regala altre quando sale di livello.',
  nwDareIs: 'Dopo una gara libera o quella del giorno, copia il risultato e sfida un amico.',
  nwRides: 'Mezzi nuovi',
  nwRidesIs: 'In garage, quando la tua classe di licenza basta.',
  nwArms: 'Armi nuove',
  nwArmsIs: 'Sulla strada, quando la tua classe di licenza basta.',
  nwRoads: 'Strade nuove',
  nwRoadsIs: 'Ogni nuova classe di licenza ne aggiunge una alla stagione.',
};
