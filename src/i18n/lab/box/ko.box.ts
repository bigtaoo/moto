import type { BoxKey } from './en.box';

export const WORDS: Record<BoxKey, string> = {
  // G05
  what: '상자마다 세 가지가 들어 있어요. 하나만 가질 수 있어요.',
  first: '기다리고 있는 상자를 열어 보세요.',
  paper: '종이 상자',
  iron: '철 상자',
  safe: '금고',
  pick: '하나를 고르세요',
  all: '세 개 다 갖기',
  got: '획득!',
  open: '열기',
  next: '다음 상자 ({n})',
  ready: '열 수 있는 상자: {n}',
  left: '다음 상자까지 {n}경기',
  how: '상자를 얻는 방법',
  byRaces: '{n}경기마다 하나. 컵 밖의 경기는 조금 덜 쳐요.',
  byCup: '컵 3위 이내',
  byTitle: '시즌 우승',
  mine: '사용 중',
  soon: '다음 잠금 해제',
  // P12
  odds: '상자 확률',
  oddsNow: '지금 나에게 적용되는 실제 확률이에요. 진행에 따라 바뀌어요.',
  whose: '누구의 카드인가',
  pity: "다음 종이 상자 {n}개 안에 '{name}' 카드가 반드시 나와요.",
  pitySure: "다음 종이 상자에는 '{name}' 카드가 반드시 들어 있어요.",
  quality: '장비 등급',
  eachSlot: '부위 {n}곳: 각각 {p}',
  eachSet: '세트 {n}종: 각각 {p}',
  // §3.3.273
  rideFit: '별 {n} 장착 완료. 이제 탈것이 더 잘 버팁니다.',
  armFit: '별 {n} 장착 완료. 이제 더 세게 때립니다.',
};
