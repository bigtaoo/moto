import type { BoxKey } from './en.box';

export const WORDS: Record<BoxKey, string> = {
  // G05
  what: 'Chaque caisse contient trois lots. Tu en gardes un.',
  first: 'Ouvre la caisse qui t’attend.',
  paper: 'Caisse en carton',
  iron: 'Caisse en fer',
  safe: 'Coffre-fort',
  pick: 'Gardes-en un :',
  all: 'Garder les trois',
  got: 'C’est à toi :',
  open: 'Ouvrir',
  next: 'Caisse suivante ({n})',
  ready: 'Caisses à ouvrir : {n}',
  left: 'Courses avant la prochaine caisse : {n}',
  how: 'D’où viennent les caisses',
  byRaces: 'Toutes les {n} courses. Hors coupe, une course compte moins.',
  byCup: 'Une coupe finie dans le top 3',
  byTitle: 'Un titre de saison',
  mine: 'Utilisé',
  soon: 'Bientôt débloqué',
  // P12
  odds: 'Probabilités',
  oddsNow: 'Voici tes vraies probabilités en ce moment. Elles changent avec ta progression.',
  whose: 'Les cartes de qui ?',
  pity: 'L’une des {n} prochaines caisses en carton contient à coup sûr des cartes pour {name}.',
  pitySure: 'Ta prochaine caisse en carton contient à coup sûr des cartes pour {name}.',
  quality: 'Qualité de l’équipement',
  eachSlot: 'Chacun des {n} emplacements : {p}',
  eachSet: 'Chacune des {n} panoplies : {p}',
  // §3.3.273
  rideFit: 'Étoile {n} posée. Ton engin encaisse mieux les coups.',
  armFit: 'Étoile {n} posée. Ça tape plus fort.',
};
