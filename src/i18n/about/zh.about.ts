import type { AboutTable } from './en.about';

export const ABOUT: AboutTable = {
  // P11
  about: '关于',
  abVersion: '版本',
  abBy: '游戏、美术、音乐和音效',
  abParts: '用到的第三方作品',
  abTexts: '许可证全文',
  feedback: '反馈',
  fbLink: '除了你写的话，邮件里只带这些：{what}',
  fbPlain: '请写信到这个地址，并附上这些：{what}',
  // P10
  dtTitle: '你的数据',
  dtText:
    '这台设备上：存档、你最佳成绩的幽灵，还有一个随机的玩家编号。我们的服务器上：这个编号下的游玩记录，没有名字，也没有 IP 地址。',
  dtId: '玩家编号',
  dtRec: '删除我的游玩记录',
  dtRecSure: '再点一次就删除',
  dtRecTip:
    '这会通知我们的服务器。记录最迟明晚删完，备份在 30 天内消失。请先做这一步，再清空设备：编号会和存档一起消失。',
  dtRecOk: '服务器已收到，今晚删除。你会换上新的编号继续玩。',
  dtRecNo: '没有成功，请稍后再试。',
  dtMail: '也可以写信到 {mail}，并附上玩家编号。',
  dtClear: '清空这台设备',
  dtClearSure: '再点一次：全部清掉',
  dtClearTip:
    '存档、设置、幽灵和玩家编号都会删除。游戏网站在线保存的那一份也会换成空存档。用真钱买的东西会保留，但买来的现金会一起清掉。排行榜上的分数归网站保管，不会删除。',
  dtClearNo: '没能全部清掉，请再试一次。',
  abPrivacy: '隐私政策',
  abTerms: '使用条款',
};
