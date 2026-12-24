// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './ko.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: '레벨 보상',
  hat20: '안전모',
  hat21: '경광등',
  hat22: '월계관',
  paint21: '청사진',
  paint22: '열지도',
  // G08: the looks only a sponsor gives
  src_sponsor: '후원 보상',
  hat23: '테이프 롤',
  hat24: '찌그러진 헬멧',
  hat25: '꼬마 우산',
  hat26: '국수 그릇',
  hat27: '왕너트',
  hat28: '스펀지 큐브',
  paint23: '청테이프',
  paint24: '찌그러진 크롬',
  paint25: '깨알 약관',
  paint26: '뜨거운 국물',
  paint27: '녹슨 볼트',
  paint28: '푹신한 착지',
  // G20: the looks only the league gives
  src_league: '리그 보상',
  paint29: '이사 상자',
  paint30: '출입금지 테이프',
  paint31: '풍선껌 스펀지',
  paint32: '탄 고무',
  paint33: '장난감 블록',
  paint34: '철골',
  paint35: '달 착륙선',
  paint36: '세공 다이아',
};
