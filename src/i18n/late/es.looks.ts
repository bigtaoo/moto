// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './es.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'Premio de nivel',
  hat20: 'Casco de obra',
  hat21: 'Luz de aviso',
  hat22: 'Corona de laurel',
  paint21: 'Plano técnico',
  paint22: 'Mapa de calor',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Premio de patrocinio',
  hat23: 'Rollo de cinta',
  hat24: 'Casco abollado',
  hat25: 'Paragüitas',
  hat26: 'Cuenco de fideos',
  hat27: 'Tuerca gigante',
  hat28: 'Cubo de espuma',
  paint23: 'Cinta americana',
  paint24: 'Cromo abollado',
  paint25: 'Letra pequeña',
  paint26: 'Caldo caliente',
  paint27: 'Tornillo oxidado',
  paint28: 'Aterrizaje suave',
  // G20: the looks only the league gives
  src_league: 'Premio de la liga',
  paint29: 'Caja de mudanza',
  paint30: 'Cinta de barrera',
  paint31: 'Espuma de chicle',
  paint32: 'Goma quemada',
  paint33: 'Ladrillo de juguete',
  paint34: 'Viga de acero',
  paint35: 'Módulo lunar',
  paint36: 'Diamante tallado',
};
