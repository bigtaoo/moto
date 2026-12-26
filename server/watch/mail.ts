// P14: the words of the watcher's mails. Plain text, in Chinese: the one reader is the owner. What they say
// comes from ops.ts, which has already taken ids and addresses out; worker.test.ts holds a whole digest still.
import type { Digest, Status } from '../ops.ts';
import type { FaultName, Incident, News, Watching } from './rules.ts';

export interface Letter {
  subject: string;
  text: string;
}

/** Where the off-site backup is, as the digest says it. */
export interface BackupState {
  /** Newest day in the bucket, days in it, and days the box has that it does not. */
  last?: string;
  kept: number;
  missing: number;
  error?: string;
}

const NAME: Record<FaultName, string> = { down: '服务器连不上', disk: '磁盘有问题', errors: '错误突然变多' };
const OVER: Record<FaultName, string> = {
  down: '服务器恢复了',
  disk: '磁盘恢复了',
  errors: '错误降回来了',
};
const TODO: Record<FaultName, string> = {
  down: '玩家还能玩游戏，但幽灵、多人和数据收集都停了。先上机器看 docker ps，再看 dx-collector 和 dx-tunnel 的日志。',
  disk: '这台机器上还有别的游戏，满了大家都写不了。先看是谁占的，再清。',
  errors: '看看最近有没有发新版本，再对照明天的摘要。',
};

export function when(ms: number, zone: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(ms)
      .map((x) => [x.type, x.value]),
  );
  return `${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

function span(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return `${min} 分钟`;
  return `${Math.floor(min / 60)} 小时${min % 60 ? ` ${min % 60} 分钟` : ''}`;
}

export function alertLetter(news: News, zone: string): Letter {
  if (news.kind === 'fault')
    return {
      subject: `[Dummy Brawl] ${NAME[news.name]}`,
      text: `${when(news.since, zone)} 发现：${news.why}\n\n${TODO[news.name]}\n\n这件事只发这一封，好了会再发一封。\n`,
    };
  return {
    subject: `[Dummy Brawl] ${OVER[news.name]}`,
    text: `${NAME[news.name]}，从 ${when(news.since, zone)} 到 ${when(news.until, zone)}，一共 ${span(news.until - news.since)}，现在好了。\n`,
  };
}

/** `digest` is a string when there are no figures: it says why. */
export function digestLetter(o: {
  day: string;
  digest: Digest | string;
  backup: BackupState | null;
  watching: Watching;
  status?: Status;
  zone: string;
}): Letter {
  const { digest: d, backup: b, watching: w, zone } = o;
  const md = o.day.slice(5);
  const out: string[] = [];
  let title = '没有拿到数字';
  if (typeof d === 'string') out.push(`没有错误数字：${d}`);
  else {
    const fresh = d.errors.filter((e) => e.fresh);
    const lost = d.writes.save;
    title = fresh.length ? `新错误 ${fresh.length} 种` : '没有新错误';
    if (lost.people) title += `，${lost.people} 人存档没写进`;
    out.push(
      `${md}（UTC）来了 ${d.people} 人，${d.hurt} 人碰到错误，${d.reported} 人有任何一种报告（含卡顿、启动慢）。`,
    );
    if (d.cut) out.push('这天的数据太大，只读了前面一部分，数字偏小。');
    out.push('', '存档写失败：');
    out.push(line('主存档', lost), line('备用的一份', d.writes.bak), line('坏存档另存', d.writes.broken));
    out.push('  同一局里每种只报一次，所以这是“碰到过”的次数，不是失败的总次数。');
    out.push('', fresh.length ? '新错误（前 14 天没见过）：' : '新错误：没有');
    for (const e of fresh) out.push(...errorLines(e, e.stack));
    const old = d.errors.filter((e) => !e.fresh);
    if (old.length) out.push('', '老错误：');
    for (const e of old) out.push(...errorLines(e));
    if (d.more) out.push(`  还有 ${d.more} 种没列。`);
  }
  out.push('', '服务器：');
  const events: string[] = w.log.map(
    (i: Incident) => `  ${when(i.from, zone)} ${NAME[i.name]}，${span(i.to - i.from)}后恢复`,
  );
  for (const [name, f] of Object.entries(w.faults))
    events.push(`  ${NAME[name as FaultName]}，从 ${when(f.since, zone)} 起还没好`);
  out.push(...(events.length ? events : ['  过去一天没有故障']));
  if (o.status) {
    const { free, total } = o.status.disk;
    out.push(`  磁盘剩 ${(free / 1024 ** 3).toFixed(1)} GB（${Math.floor((free / total) * 100)}%）`);
  }
  out.push('', '异地备份：');
  if (!b) out.push('  没有开');
  else {
    out.push(b.last ? `  最新到 ${b.last}，一共 ${b.kept} 天` : '  还一天都没有');
    if (b.missing) out.push(`  还差 ${b.missing} 天，正在一天天补`);
    if (b.error) out.push(`  上次没成：${b.error}`);
  }
  out.push('', '这封信每天早上都会来。哪天没来，就是看门的程序自己停了，要去 Cloudflare 后台看 dummy-brawl-watch。');
  return { subject: `[Dummy Brawl] ${md} 摘要：${title}`, text: `${out.join('\n')}\n` };
}

const line = (name: string, n: { people: number; reports: number }): string =>
  `  ${name}：${n.people ? `${n.people} 人，${n.reports} 次` : '没有'}`;

/** An error, where it was thrown and, with its stack, who called that, one a line. */
const errorLines = (e: Digest['errors'][number], stack = e.at): string[] => [
  `  ${e.text} — ${e.people} 人，${e.reports} 次`,
  ...(stack ? stack.split(' < ').map((f, i) => `    ${i ? '← ' : '在 '}${f}`) : []),
];
