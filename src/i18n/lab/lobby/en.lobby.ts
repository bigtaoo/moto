// The lobby's words (src/i18n/lab.ts).

export const WORDS = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Archive',
  box: 'Test crates',
  mods: 'Workshop',
  research: 'Research',
  sponsor: 'Sponsors',
  licence: 'Licence',
  gear: 'Armoury',
  rally: 'Rally',
  crew: 'Crew',
  trophy: 'Trophy room',
  market: 'Flea market',
  train: 'Training',
  tower: 'Crash tower',
  league: 'League',
  hunt: 'Bounties',
  depts: 'Departments',
  enter: 'Go in',
  opened: 'New in the lab:',
  // §3.3.210
  tour: 'Start here: {dept}',
  spend: 'Spend here next:',
  // S217
  nextDoor: 'Next door: race {n}',
  // P12
  powBare: 'What everybody has',
  powWhy:
    'Attack and defence make each other worth more. Each line shows what it adds on average, and together they make your power.',
};

export type LobbyKey = keyof typeof WORDS;
