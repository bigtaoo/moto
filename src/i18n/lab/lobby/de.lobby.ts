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
  // P12
  powBare: 'Was jeder hat',
  powWhy:
    'Angriff und Abwehr verstärken sich gegenseitig. Jede Zeile zeigt, was sie im Schnitt bringt; zusammen ergibt das deine Stärke.',
  // P15
  news: 'Neu im Spiel',
  nwLab: 'Das Crashlabor ist da',
  nwOpen: 'Schon offen für dich',
  nwLater: 'Kommt noch',
  nwRace: 'Öffnet bei Rennen {n}',
  nwLevel: 'Öffnet bei Archiv-Level {n}',
  nwSeason: 'Öffnet in Saison {n}',
  nwPaints: 'Neue Lacke',
  nwPaintsIs: 'Das Archiv gibt mehr davon her, wenn sein Level steigt.',
  nwDareIs: 'Kopier nach einem freien Rennen oder Tagesrennen dein Ergebnis für einen Freund.',
  nwRides: 'Neue Fahrzeuge',
  nwRidesIs: 'In der Garage, sobald deine Lizenzklasse reicht.',
  nwArms: 'Neue Waffen',
  nwArmsIs: 'Liegen auf der Straße, sobald deine Lizenzklasse reicht.',
  nwRoads: 'Neue Strecken',
  nwRoadsIs: 'Jede neue Lizenzklasse bringt eine weitere in die Saison.',
  // P15b
  nwBack: 'Belohnungen auf einer Seite',
  nwBackIs: 'Komm am nächsten Tag wieder: Alles, was wartet, steht auf einer Seite, mit einem Knopf für alles.',
  nwOdds: 'Chancen der Testkisten',
  nwOddsIs: 'Bei den Testkisten zeigt ein Knopf deine echten Chancen für alles, was drin ist.',
  nwPow: 'Woraus deine Stärke besteht',
  nwPowIs: 'Tippe oben im Labor auf deine Stärke und sieh, was jeder Teil bringt.',
  nwMany: 'Mehrere Stufen auf einmal',
  nwManyIs: 'Wenn es reicht, kaufst du fünf Stufen auf einmal oder so viele, wie du bezahlen kannst.',
  nwData: 'Deine Daten',
  nwDataIs:
    'Vom Titel aus: Einstellungen, Weitere Einstellungen, Über das Spiel. Dort siehst du, was gespeichert ist, und kannst es löschen.',
};
