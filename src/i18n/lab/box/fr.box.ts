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
  byRaces: 'Toutes les {n} courses. Hors coupe, une course compte pour moitié.',
  byCup: 'Une coupe finie dans le top 3',
  byTitle: 'Un titre de saison',
  mine: 'Utilisé',
  soon: 'Bientôt débloqué',
};
