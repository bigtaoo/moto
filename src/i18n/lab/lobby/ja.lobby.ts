import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: '資料室',
  box: 'テスト箱',
  mods: '改造室',
  research: '研究部',
  sponsor: 'スポンサー',
  licence: 'ライセンス',
  gear: '装備庫',
  rally: 'ラリー',
  crew: 'クルー',
  trophy: '陳列室',
  market: 'のみの市',
  train: '特訓場',
  tower: '衝突タワー',
  league: 'リーグ',
  hunt: '賞金首',
  depts: '部門',
  enter: '入る',
  opened: '研究所に新登場：',
  // §3.3.210
  tour: 'まずはここ：{dept}',
  spend: '次のお金はここに：',
  // S217
  nextDoor: '次の扉：{n}戦目',
};
