// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './pt.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'Prêmio de nível',
  hat20: 'Capacete de obra',
  hat21: 'Giroflex',
  hat22: 'Coroa de louros',
  paint21: 'Planta técnica',
  paint22: 'Mapa de calor',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Prêmio de patrocínio',
  hat23: 'Rolo de fita',
  hat24: 'Capacete amassado',
  hat25: 'Guarda-chuvinha',
  hat26: 'Tigela de macarrão',
  hat27: 'Porca gigante',
  hat28: 'Cubo de espuma',
  paint23: 'Fita adesiva',
  paint24: 'Cromo amassado',
  paint25: 'Letras miúdas',
  paint26: 'Caldo quente',
  paint27: 'Parafuso enferrujado',
  paint28: 'Pouso macio',
  // G20: the looks only the league gives
  src_league: 'Prêmio da liga',
  paint29: 'Caixa de mudança',
  paint30: 'Fita de isolamento',
  paint31: 'Espuma chiclete',
  paint32: 'Borracha queimada',
  paint33: 'Bloco de montar',
  paint34: 'Viga de aço',
  paint35: 'Módulo lunar',
  paint36: 'Diamante lapidado',
};
