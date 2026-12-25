import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Archiwum',
  box: 'Skrzynie',
  mods: 'Warsztat',
  research: 'Badania',
  sponsor: 'Sponsorzy',
  licence: 'Licencja',
  gear: 'Zbrojownia',
  rally: 'Rajd',
  crew: 'Załoga',
  trophy: 'Trofea',
  market: 'Pchli targ',
  train: 'Trening',
  tower: 'Wieża zderzeń',
  league: 'Liga',
  hunt: 'Łowy',
  depts: 'Działy',
  enter: 'Wejdź',
  opened: 'Nowe w laboratorium:',
  // §3.3.210
  tour: 'Zacznij tutaj: {dept}',
  spend: 'Najpierw wydaj tutaj:',
  // S217
  nextDoor: 'Następne drzwi: wyścig {n}',
  // P12
  powBare: 'To, co ma każdy',
  powWhy: 'Atak i obrona wzmacniają się nawzajem. Każdy wiersz pokazuje, ile średnio dodaje, a razem dają twoją moc.',
};
