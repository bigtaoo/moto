// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['이 차선은 내 거야.', '브레이크 밟았어야지!', '야, 내 차선이야!'], // Bumper
  ['우히히!', '앗! 미안! 아닌가!', '워워워!'], // Wobbles
  ['가만 안 둬!', '내가 말했지.', '아야! 또야?!'], // Dent
  ['바람막이 고마워!', '딱 붙었다!', '야, 반칙이야!'], // Sticker
  ['너무 가까워!', '미안! 미안!', '왜 나야?!'], // Nugget
  ['결승선에서 보자!', '비켜!', '도색 조심해!'], // Torque
  ['오, 내 거!', '먼저 줍는 사람이 임자!', '야, 내가 찾은 건데!'], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['수영 누들', '수영 누들!'],
    chicken: ['고무 닭', '고무 닭!'],
    cone: ['라바콘', '라바콘!'],
    foam: ['소화기', '소화기!'],
    // G17
    plunger: ['뚫어뻥', '뚫어뻥!'],
    baguette: ['바게트', '바게트!'],
    hammer: ['뿅망치', '뿅망치!'],
    mop: ['대걸레', '대걸레!'],
    sign: ['도로 표지판', '도로 표지판!'],
  },
  took: '{name}이(가) 무기를 뺏었다!',
  perk: {
    magnet: ['긴 팔', '길 위의 무기를 더 멀리서 줍는다.'],
    two: ['큰 바구니', '무기를 하나 더 들고 다닌다.'],
    swivel: ['회전 의자', '양쪽 상대 모두 때릴 수 있다.'],
    grip: ['든든한 타이어', '기름과 미끄러운 길에도 끄떡없다.'],
    rocket: ['터보 물내림', '강펀치를 두 배 빨리 모은다.'],
    heavy: ['무쇠', '공격이 상대를 훨씬 멀리 밀어낸다.'],
  },
  cue: {
    cones: '콘 간다!',
    oil: '기름 조심!',
    buggy: '경비원! 여기야!',
    ice: '미끄러워질 거야!',
    foam: '꼼짝 마!',
  },
};
