import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: '기록실',
  box: '실험 상자',
  mods: '개조실',
  research: '연구부',
  sponsor: '후원부',
  licence: '면허',
  gear: '장비고',
  rally: '랠리',
  crew: '크루',
  trophy: '전시실',
  market: '벼룩시장',
  train: '훈련장',
  tower: '충돌 타워',
  league: '리그',
  hunt: '현상금',
  depts: '부서',
  enter: '들어가기',
  opened: '연구소 새 소식:',
  // §3.3.210
  tour: '여기부터: {dept}',
  spend: '돈은 여기에 먼저:',
  // S217
  nextDoor: '다음 문: {n}번째 경기',
  // P12
  powBare: '누구나 가진 기본값',
  powWhy: '공격과 방어는 서로의 효과를 키워 줘요. 각 줄은 평균적으로 더해 주는 만큼이고, 모두 합치면 내 전투력이에요.',
  // P15
  news: '새로 생긴 것',
  nwLab: '충돌 연구소가 열렸어요',
  nwOpen: '지금 갈 수 있는 곳',
  nwLater: '아직 안 열린 것',
  nwRace: '{n}번째 경기에 열려요',
  nwLevel: '기록실 레벨 {n}에 열려요',
  nwSeason: '시즌 {n}에 열려요',
  nwPaints: '새 도색',
  nwPaintsIs: '기록실 레벨이 오르면 더 받아요.',
  nwDareIs: '자유 레이스나 일일 레이스가 끝나면 기록을 복사해 친구에게 도전하세요.',
  nwRides: '새 탈것',
  nwRidesIs: '면허 급이 오르면 차고에서 살 수 있어요.',
  nwArms: '새 무기',
  nwArmsIs: '면허 급이 오르면 길에 놓여 있어요.',
  nwRoads: '새 도로',
  nwRoadsIs: '면허 급이 오를 때마다 시즌에 하나씩 늘어요.',
};
