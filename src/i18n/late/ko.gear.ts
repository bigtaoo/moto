// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: '잔디깎이',
  ride7: '수하물 카트',
  ride8: '병원 침대',
  ride9: '범퍼카',
  ride10: '오리 튜브',
  ride11: '시험 썰매',
  blurb6: '4단 변속, 칼날 덮개 없음.',
  blurb7: '공항에서 빌렸다. 영원히.',
  blurb8: '면회 시간이 끝났습니다.',
  blurb9: '아직 동전이 들어 있다.',
  blurb10: '선인장 근처 사용 금지.',
  blurb11: '벽 하나를 위해 만들었다. 운전은 네 몫.',
  // their knacks: the name, and what it does
  kn_mow: '옆 배출구',
  kn_mow_is: '바짝 뒤따르는 상대는 풀을 뒤집어쓰고 느려진다.',
  kn_bags: '여분의 가방',
  kn_bags_is: '가방이 세 번 대신 맞는다. 떨어진 가방에 뒷사람이 걸려 넘어진다.',
  kn_drip: '링거',
  kn_drip_is: '달리는 동안 몇 초마다 체력 1을 회복한다.',
  kn_bumper: '고무 테두리',
  kn_bumper_is: '옆에서 닿은 상대가 튕겨 나간다.',
  kn_bounce: '공기 가득',
  kn_bounce_is: '차에 부딪히면 위로 튕겨 넘고, 다시 바람을 채운다.',
  kn_launch: '사출기',
  kn_launch_is: '넘어져도 금세 최고 속도로 돌아온다.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: '{c}급',
  rideTop: '레전드',
  // a rival fell over a suitcase the player dropped
  intoBag: '네 짐에 걸려 넘어졌다! +${n}',
};
