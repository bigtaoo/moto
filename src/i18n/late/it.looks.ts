// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './it.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'Premio di livello',
  hat20: 'Elmetto da cantiere',
  hat21: 'Lampeggiante',
  hat22: "Corona d'alloro",
  paint21: 'Progetto',
  paint22: 'Mappa termica',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Premio dello sponsor',
  hat23: 'Rotolo di nastro',
  hat24: 'Casco ammaccato',
  hat25: 'Ombrellino',
  hat26: 'Ciotola di noodle',
  hat27: 'Dado gigante',
  hat28: 'Cubo di gommapiuma',
  paint23: 'Nastro adesivo',
  paint24: 'Cromo ammaccato',
  paint25: 'Clausole in piccolo',
  paint26: 'Brodo bollente',
  paint27: 'Bullone arrugginito',
  paint28: 'Atterraggio morbido',
  // G20: the looks only the league gives
  src_league: 'Premio della lega',
  paint29: 'Scatolone',
  paint30: 'Nastro da cantiere',
  paint31: 'Spugna al chewing-gum',
  paint32: 'Gomma bruciata',
  paint33: 'Mattoncino',
  paint34: 'Trave d’acciaio',
  paint35: 'Modulo lunare',
  paint36: 'Diamante tagliato',
};
