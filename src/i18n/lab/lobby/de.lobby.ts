import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Archiv',
  box: 'Testkisten',
  mods: 'Umbau',
  research: 'Forschung',
  sponsor: 'Sponsoren',
  licence: 'Lizenz',
  gear: 'Rüstkammer',
  rally: 'Rallye',
  crew: 'Crew',
  trophy: 'Trophäen',
  market: 'Flohmarkt',
  train: 'Training',
  tower: 'Crashturm',
  league: 'Liga',
  hunt: 'Kopfgelder',
  depts: 'Abteilungen',
  enter: 'Hinein',
  opened: 'Neu im Labor:',
  // §3.3.210
  tour: 'Fang hier an: {dept}',
  spend: 'Hier ist dein Geld richtig:',
  // S217
  nextDoor: 'Nächste Tür: Rennen {n}',
};
