// G17
import type { NewGearTable } from './en.gear';

export const NEW_GEAR: NewGearTable = {
  // G17
  // the rides the licence classes open (src/sim/rides.ts)
  ride6: 'Газонокосилка',
  ride7: 'Багажная тележка',
  ride8: 'Больничная койка',
  ride9: 'Машинка с автодрома',
  ride10: 'Надувная утка',
  ride11: 'Испытательные сани',
  blurb6: 'Четыре скорости, защиты нет.',
  blurb7: 'Взята в аэропорту. Навсегда.',
  blurb8: 'Часы посещения окончены.',
  blurb9: 'Внутри застрял жетон.',
  blurb10: 'Беречь от кактусов.',
  blurb11: 'Созданы ради одной стены. Рулить тебе.',
  // their knacks: the name, and what it does
  kn_mow: 'Боковой выброс',
  kn_mow_is: 'Кто висит на хвосте, ест траву и теряет скорость.',
  kn_bags: 'Запасные чемоданы',
  kn_bags_is: 'Три удара примет чемодан. Он упадёт, и следующий споткнётся.',
  kn_drip: 'Капельница',
  kn_drip_is: 'Каждые несколько секунд возвращает единицу здоровья.',
  kn_bumper: 'Резиновый обод',
  kn_bumper_is: 'Кто коснётся сбоку, отлетает прочь.',
  kn_bounce: 'Полна воздуха',
  kn_bounce_is: 'Отскакивает поверх машины, потом надувается снова.',
  kn_launch: 'Катапульта',
  kn_launch_is: 'После падения мгновенно набирает скорость.',
  // what opens them, after "Unlocks:" (rideAt, unlocks)
  rideCls: 'класс {c}',
  rideTop: 'Легенда',
  // a rival fell over a suitcase the player dropped
  intoBag: 'СПОТКНУЛСЯ О ТВОЙ БАГАЖ! +${n}',
};
