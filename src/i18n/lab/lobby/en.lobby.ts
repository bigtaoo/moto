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
  // P15
  news: 'What’s new',
  nwLab: 'The Crash Lab is here',
  nwOpen: 'Open to you now',
  nwLater: 'Still to come',
  nwRace: 'Opens at race {n}',
  nwLevel: 'Opens at archive level {n}',
  nwSeason: 'Opens in season {n}',
  nwPaints: 'New paints',
  nwPaintsIs: 'The archive hands out more of them as its level goes up.',
  nwDareIs: 'After a free race or a daily, copy your result for a friend to beat.',
  nwRides: 'New rides',
  nwRidesIs: 'In the garage, once your licence class is high enough.',
  nwArms: 'New weapons',
  nwArmsIs: 'They lie on the road once your licence class is high enough.',
  nwRoads: 'New roads',
  nwRoadsIs: 'Each new licence class brings another one into the season.',
  // P15b
  nwBack: 'Rewards on one page',
  nwBackIs: 'Come back the next day, and all that waits for you is on one page, with one button to take it.',
  nwOdds: 'Crate odds',
  nwOddsIs: 'The crates have a button that shows your real odds for everything in them.',
  nwPow: 'What your power is made of',
  nwPowIs: 'Tap your power at the top of the lab to see what each part adds.',
  nwMany: 'Several levels at once',
  nwManyIs: 'With enough saved up, buy five levels in one go, or as many as you can pay for.',
  nwData: 'Your data',
  nwDataIs: 'From the title: Settings, More settings, About. See what is stored, and delete it if you like.',
};

export type LobbyKey = keyof typeof WORDS;
