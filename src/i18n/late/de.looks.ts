// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './de.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'Level-Belohnung',
  hat20: 'Bauhelm',
  hat21: 'Warnleuchte',
  hat22: 'Lorbeerkranz',
  paint21: 'Blaupause',
  paint22: 'Wärmebild',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Sponsoren-Belohnung',
  hat23: 'Klebebandrolle',
  hat24: 'Beulenhelm',
  hat25: 'Schirmchen',
  hat26: 'Nudelschüssel',
  hat27: 'Riesenmutter',
  hat28: 'Schaumstoffwürfel',
  paint23: 'Panzertape',
  paint24: 'Verbeultes Chrom',
  paint25: 'Kleingedrucktes',
  paint26: 'Heiße Brühe',
  paint27: 'Rostige Schraube',
  paint28: 'Weiche Landung',
  // G20: the looks only the league gives
  src_league: 'Liga-Preis',
  paint29: 'Umzugskarton',
  paint30: 'Absperrband',
  paint31: 'Kaugummischaum',
  paint32: 'Verbrannter Gummi',
  paint33: 'Spielzeugstein',
  paint34: 'Stahlträger',
  paint35: 'Mondlander',
  paint36: 'Geschliffener Diamant',
};
