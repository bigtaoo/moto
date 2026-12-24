// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './zh.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: '等级奖励',
  hat20: '安全帽',
  hat21: '警示灯',
  hat22: '桂冠',
  paint21: '蓝图',
  paint22: '热力图',
  // G08: the looks only a sponsor gives
  src_sponsor: '赞助奖励',
  hat23: '胶带卷',
  hat24: '瘪头盔',
  hat25: '小雨伞',
  hat26: '面碗',
  hat27: '巨型螺母',
  hat28: '海绵块',
  paint23: '强力胶带',
  paint24: '瘪掉的镀铬',
  paint25: '合同小字',
  paint26: '滚烫面汤',
  paint27: '生锈螺栓',
  paint28: '软着陆',
  // G20: the looks only the league gives
  src_league: '联赛奖励',
  paint29: '搬家纸箱',
  paint30: '警戒胶带',
  paint31: '泡泡糖泡沫',
  paint32: '烧胎橡胶',
  paint33: '积木块',
  paint34: '钢梁',
  paint35: '登月舱',
  paint36: '切割钻石',
};
