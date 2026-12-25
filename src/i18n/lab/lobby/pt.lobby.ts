import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Arquivo',
  box: 'Caixas',
  mods: 'Oficina',
  research: 'Pesquisa',
  sponsor: 'Patrocínio',
  licence: 'Licença',
  gear: 'Arsenal',
  rally: 'Rali',
  crew: 'Equipe',
  trophy: 'Troféus',
  market: 'Brechó',
  train: 'Treino',
  tower: 'Torre de colisão',
  league: 'Liga',
  hunt: 'Recompensas',
  depts: 'Setores',
  enter: 'Entrar',
  opened: 'Novo no laboratório:',
  // §3.3.210
  tour: 'Comece aqui: {dept}',
  spend: 'Gaste primeiro aqui:',
  // S217
  nextDoor: 'Próxima porta: corrida {n}',
  // P12
  powBare: 'O que todo mundo tem',
  powWhy:
    'Ataque e defesa se fortalecem um ao outro. Cada linha mostra quanto ela acrescenta em média; juntas, elas formam o seu poder.',
  // P15
  news: 'Novidades',
  nwLab: 'O Laboratório chegou',
  nwOpen: 'Já aberto para você',
  nwLater: 'Ainda por abrir',
  nwRace: 'Abre na corrida {n}',
  nwLevel: 'Abre no nível {n} do Arquivo',
  nwSeason: 'Abre na temporada {n}',
  nwPaints: 'Pinturas novas',
  nwPaintsIs: 'O Arquivo dá mais quando sobe de nível.',
  nwDareIs: 'Depois de uma corrida livre ou da diária, copie seu resultado e desafie um amigo.',
  nwRides: 'Veículos novos',
  nwRidesIs: 'Na garagem, quando sua classe de licença bastar.',
  nwArms: 'Armas novas',
  nwArmsIs: 'Na estrada, quando sua classe de licença bastar.',
  nwRoads: 'Estradas novas',
  nwRoadsIs: 'Cada nova classe de licença traz mais uma para a temporada.',
};
