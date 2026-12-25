import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Archives',
  box: 'Caisses',
  mods: 'Atelier',
  research: 'Recherche',
  sponsor: 'Sponsors',
  licence: 'Licence',
  gear: 'Armurerie',
  rally: 'Rallye',
  crew: 'Équipe',
  trophy: 'Trophées',
  market: 'Brocante',
  train: 'Entraînement',
  tower: 'Tour de choc',
  league: 'Ligue',
  hunt: 'Primes',
  depts: 'Services',
  enter: 'Entrer',
  opened: 'Nouveau au labo :',
  // §3.3.210
  tour: 'Commence ici : {dept}',
  spend: 'À acheter en premier :',
  // S217
  nextDoor: 'Prochaine porte : course {n}',
  // P12
  powBare: 'Ce que tout le monde a',
  powWhy:
    'L’attaque et la défense se renforcent l’une l’autre. Chaque ligne montre ce qu’elle apporte en moyenne ; ensemble, elles font ta puissance.',
};
