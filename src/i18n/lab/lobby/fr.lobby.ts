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
  // P15
  news: 'Nouveautés',
  nwLab: 'Le Labo de crash est là',
  nwOpen: 'Déjà ouvert pour toi',
  nwLater: 'Pas encore ouvert',
  nwRace: 'Ouvre à la course {n}',
  nwLevel: 'Ouvre au niveau {n} des Archives',
  nwSeason: 'Ouvre à la saison {n}',
  nwPaints: 'Nouvelles peintures',
  nwPaintsIs: 'Les Archives en donnent d’autres quand leur niveau monte.',
  nwDareIs: 'Après une course libre ou du jour, copie ton résultat pour défier un ami.',
  nwRides: 'Nouveaux véhicules',
  nwRidesIs: 'Au garage, dès que ta classe de licence suffit.',
  nwArms: 'Nouvelles armes',
  nwArmsIs: 'Sur la route, dès que ta classe de licence suffit.',
  nwRoads: 'Nouvelles routes',
  nwRoadsIs: 'Chaque nouvelle classe de licence en ajoute une à la saison.',
};
