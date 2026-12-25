import type { AboutTable } from './en.about';

export const ABOUT: AboutTable = {
  // P11
  about: '게임 정보',
  abVersion: '버전',
  abBy: '게임, 아트, 음악, 효과음',
  abParts: '사용한 외부 저작물',
  abTexts: '라이선스 전문',
  feedback: '의견 보내기',
  fbLink: '직접 쓴 글 외에 메일에 담기는 것은 이것뿐입니다: {what}',
  fbPlain: '이 주소로 보내 주세요. 다음 내용도 함께 적어 주세요: {what}',
  // P10
  dtTitle: '내 데이터',
  dtText:
    '이 기기: 저장 데이터, 최고 주행의 고스트, 무작위 플레이어 ID. 우리 서버: 그 ID로 플레이한 기록. 이름과 IP 주소는 없습니다.',
  dtId: '플레이어 ID',
  dtRec: '내 플레이 기록 삭제',
  dtRecSure: '한 번 더 누르면 삭제',
  dtRecTip:
    '서버에 요청을 보냅니다. 기록은 늦어도 내일 밤까지, 백업은 30일 안에 사라집니다. 기기를 비우기 전에 먼저 하세요. ID는 저장 데이터와 함께 사라집니다.',
  dtRecOk: '서버가 요청을 받았고 오늘 밤 삭제합니다. 이제 새 ID로 계속 플레이합니다.',
  dtRecNo: '실패했습니다. 나중에 다시 시도해 주세요.',
  dtMail: '또는 {mail}로 플레이어 ID를 적어 보내 주세요.',
  dtClear: '이 기기 비우기',
  dtClearSure: '한 번 더 누르면 모두 삭제',
  dtClearTip:
    '저장 데이터, 설정, 고스트, 플레이어 ID가 사라집니다. 게임 사이트가 온라인에 보관하는 사본도 빈 데이터로 바뀝니다. 실제 돈으로 산 것은 남지만, 산 게임 머니는 사라집니다. 순위표 점수는 사이트에 남습니다.',
  dtClearNo: '모두 지우지는 못했습니다. 다시 시도해 주세요.',
  abPrivacy: '개인정보 처리방침',
  abTerms: '이용 약관',
};
