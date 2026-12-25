import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Archivo',
  box: 'Cajas',
  mods: 'Taller',
  research: 'Investigación',
  sponsor: 'Patrocinio',
  licence: 'Licencia',
  gear: 'Armería',
  rally: 'Rally',
  crew: 'Equipo',
  trophy: 'Trofeos',
  market: 'Mercadillo',
  train: 'Entreno',
  tower: 'Torre',
  league: 'Liga',
  hunt: 'Recompensas',
  depts: 'Departamentos',
  enter: 'Entrar',
  opened: 'Nuevo en el laboratorio:',
  // §3.3.210
  tour: 'Empieza aquí: {dept}',
  spend: 'Gasta primero aquí:',
  // S217
  nextDoor: 'Próxima puerta: carrera {n}',
  // P12
  powBare: 'Lo que tiene todo el mundo',
  powWhy:
    'El ataque y la defensa se potencian entre sí. Cada línea muestra lo que aporta de media; todas juntas suman tu poder.',
};
