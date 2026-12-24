// G04, G08
import type { LooksTable } from './en.looks';
import { NEW_GEAR } from './ru.gear';

export const LOOKS: LooksTable = {
  ...NEW_GEAR,
  // G04: the looks only the dummy's level gives
  src_level: 'Награда за уровень',
  hat20: 'Строительная каска',
  hat21: 'Мигалка',
  hat22: 'Лавровый венок',
  paint21: 'Чертёж',
  paint22: 'Тепловая карта',
  // G08: the looks only a sponsor gives
  src_sponsor: 'Награда спонсора',
  hat23: 'Моток скотча',
  hat24: 'Мятый шлем',
  hat25: 'Зонтик',
  hat26: 'Миска лапши',
  hat27: 'Огромная гайка',
  hat28: 'Поролоновый куб',
  paint23: 'Армированный скотч',
  paint24: 'Мятый хром',
  paint25: 'Мелкий шрифт',
  paint26: 'Горячий бульон',
  paint27: 'Ржавый болт',
  paint28: 'Мягкая посадка',
  // G20: the looks only the league gives
  src_league: 'Награда лиги',
  paint29: 'Коробка для переезда',
  paint30: 'Оградительная лента',
  paint31: 'Поролон-жвачка',
  paint32: 'Жжёная резина',
  paint33: 'Кубик конструктора',
  paint34: 'Стальная балка',
  paint35: 'Лунный модуль',
  paint36: 'Огранённый алмаз',
};
