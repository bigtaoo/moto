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
};
