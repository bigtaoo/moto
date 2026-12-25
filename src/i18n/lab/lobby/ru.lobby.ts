import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'Архив',
  box: 'Ящики',
  mods: 'Мастерская',
  research: 'Исследования',
  sponsor: 'Спонсоры',
  licence: 'Лицензия',
  gear: 'Склад',
  rally: 'Ралли',
  crew: 'Команда',
  trophy: 'Трофеи',
  market: 'Барахолка',
  train: 'Тренировка',
  tower: 'Краш-башня',
  league: 'Лига',
  hunt: 'Награды',
  depts: 'Отделы',
  enter: 'Войти',
  opened: 'Новое в краш-лабе:',
  // §3.3.210
  tour: 'Начни отсюда: {dept}',
  spend: 'Сначала потрать сюда:',
  // S217
  nextDoor: 'Следующая дверь: заезд {n}',
};
