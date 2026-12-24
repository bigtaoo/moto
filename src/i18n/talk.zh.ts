// S12 (§3.3.108): the rivals' lines in this language; the order and the meaning are in talk.en.ts.
import type { Gear, Lines } from './talk.en';

export const LINES: Lines = [
  ['这道归我了。', '早该刹车！', '喂，那是我的道！'], // Bumper
  ['呜呼～', '哎呀！对不起！才怪！', '哇哇哇！'], // Wobbles
  ['你会后悔的！', '早说了。', '哎哟！又来？！'], // Dent
  ['谢谢带我一程！', '黏上你了！', '喂，不公平！'], // Sticker
  ['太近了！太近了！', '对不起！对不起！', '为什么是我？！'], // Nugget
  ['终点见！', '让开！', '小心我的漆！'], // Torque
  ['哦，归我了！', '捡到就是我的！', '喂，那是我先看到的！'], // Crumple
];

// S12b (§3.3.110): the new weapons, the rides' knacks and the bosses' shouts; meaning in talk.en.ts.
export const GEAR: Gear = {
  weapon: {
    noodle: ['泡沫浮条', '泡沫浮条！'],
    chicken: ['橡胶鸡', '橡胶鸡！'],
    cone: ['路锥', '路锥！'],
    foam: ['灭火器', '灭火器！'],
    // G17
    plunger: ['马桶搋', '马桶搋！'],
    baguette: ['法棍', '法棍！'],
    hammer: ['充气锤', '充气锤！'],
    mop: ['拖把', '拖把！'],
    sign: ['路牌', '路牌！'],
  },
  took: '{name}抢走了！',
  perk: {
    magnet: ['长手臂', '离得更远也能捡起路上的武器。'],
    two: ['大篮子', '多带一件武器，第一件没了就换上。'],
    swivel: ['转椅', '挥击能打到两侧的车手。'],
    grip: ['稳胎', '油污和滑地都影响不了它。'],
    rocket: ['涡轮冲水', '重拳蓄力快一倍。'],
    heavy: ['铸铁', '出手能把人推得更远。'],
  },
  cue: {
    cones: '路锥来咯！',
    oil: '小心油！',
    buggy: '保安！这边！',
    ice: '冻你个透心凉！',
    foam: '别动！',
  },
};
