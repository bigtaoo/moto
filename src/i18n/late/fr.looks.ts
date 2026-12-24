// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './fr.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'Récompense de niveau',
  hat20: 'Casque de chantier',
  hat21: 'Gyrophare',
  hat22: 'Couronne de laurier',
  paint21: "Plan d'atelier",
  paint22: 'Carte thermique',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Récompense de sponsor',
  hat23: 'Rouleau de scotch',
  hat24: 'Casque cabossé',
  hat25: 'Mini-parapluie',
  hat26: 'Bol de nouilles',
  hat27: 'Écrou géant',
  hat28: 'Cube de mousse',
  paint23: 'Gros scotch',
  paint24: 'Chrome cabossé',
  paint25: 'Petits caractères',
  paint26: 'Bouillon brûlant',
  paint27: 'Boulon rouillé',
  paint28: 'Atterrissage en douceur',
  // G20: the looks only the league gives
  src_league: 'Récompense de ligue',
  paint29: 'Carton de déménagement',
  paint30: 'Ruban de chantier',
  paint31: 'Mousse chewing-gum',
  paint32: 'Gomme brûlée',
  paint33: 'Brique de jeu',
  paint34: 'Poutre d’acier',
  paint35: 'Module lunaire',
  paint36: 'Diamant taillé',
};
