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
  // P15
  news: 'Novedades',
  nwLab: 'Ya está aquí el Laboratorio',
  nwOpen: 'Ya puedes entrar',
  nwLater: 'Aún por abrir',
  nwRace: 'Abre en la carrera {n}',
  nwLevel: 'Abre en el nivel {n} del Archivo',
  nwSeason: 'Abre en la temporada {n}',
  nwPaints: 'Pinturas nuevas',
  nwPaintsIs: 'El Archivo te da más cuando sube de nivel.',
  nwDareIs: 'Tras una carrera libre o la diaria, copia tu resultado y reta a un amigo.',
  nwRides: 'Vehículos nuevos',
  nwRidesIs: 'En el garaje, cuando tu clase de licencia alcance.',
  nwArms: 'Armas nuevas',
  nwArmsIs: 'En la carretera, cuando tu clase de licencia alcance.',
  nwRoads: 'Carreteras nuevas',
  nwRoadsIs: 'Cada nueva clase de licencia suma una a la temporada.',
};
