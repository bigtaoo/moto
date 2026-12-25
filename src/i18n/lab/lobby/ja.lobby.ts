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
  // P12
  powBare: 'だれもが持つ基本の力',
  powWhy:
    '攻撃と防御はたがいに効果を高め合います。各行は平均でどれだけ増やしているかを示し、合計があなたの戦力になります。',
  // P15
  news: '新しくなったこと',
  nwLab: '衝突研究所ができた',
  nwOpen: 'もう行ける場所',
  nwLater: 'これから開く場所',
  nwRace: '{n}戦目で開く',
  nwLevel: '資料室レベル {n} で開く',
  nwSeason: 'シーズン {n} で開く',
  nwPaints: '新しい塗装',
  nwPaintsIs: '資料室のレベルが上がると、もっともらえる。',
  nwDareIs: 'フリーレースかデイリーのあと、結果をコピーして友だちに挑もう。',
  nwRides: '新しい乗り物',
  nwRidesIs: 'ライセンスの級が上がると、ガレージで買える。',
  nwArms: '新しい武器',
  nwArmsIs: 'ライセンスの級が上がると、道に落ちている。',
  nwRoads: '新しいコース',
  nwRoadsIs: 'ライセンスの級が上がるたび、シーズンに1つ増える。',
};
