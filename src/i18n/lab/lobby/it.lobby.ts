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
};
