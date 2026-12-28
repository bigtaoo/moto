// The server under the drill (§3.3.269): server/main.ts as the box runs it, with a wire to the drill. Over it the drill
// reads the memory and how late the loop ran, breaks the disk (the file calls throw what a full or a locked disk throws),
// and asks for the stop Compose asks for. DRILL_OPTS starts the collector with shorter times in main.ts's place.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { monitorEventLoopDelay } from 'node:perf_hooks';

const real = { ...fs };
/** What the disk answers now: '' as it is, 'full' (half of it fits), 'locked' (nothing may be written), 'gone' (nor listed). */
let fault = '';
const broken = (code) => Object.assign(new Error(`${code}: the drill broke the disk`), { code });

for (const name of ['appendFileSync', 'writeFileSync', 'renameSync', 'mkdirSync']) {
  fs[name] = (...args) => {
    const ours = !String(args[0]).includes('node_modules');
    if ((fault === 'locked' || fault === 'gone') && ours && name !== 'mkdirSync') throw broken('EACCES');
    if (fault === 'full' && ours && (name === 'appendFileSync' || name === 'writeFileSync')) {
      const text = String(args[1]);
      real[name](args[0], text.slice(0, text.length >> 1), ...args.slice(2));
      throw broken('ENOSPC');
    }
    return real[name](...args);
  };
}
fs.readdirSync = (...args) => {
  if (fault === 'gone') throw broken('EIO');
  return real.readdirSync(...args);
};
syncBuiltinESMExports();

const loop = monitorEventLoopDelay({ resolution: 10 });
loop.enable();
let top = 0;
const weigh = setInterval(() => (top = Math.max(top, process.memoryUsage.rss())), 100);
weigh.unref();

process.on('message', (m) => {
  if (m.fault !== undefined) fault = m.fault;
  if (m.gc) globalThis.gc?.();
  const kinds = process.getActiveResourcesInfo();
  const mem = process.memoryUsage();
  process.send?.({
    id: m.id,
    rss: mem.rss,
    top: Math.max(top, mem.rss),
    heap: mem.heapUsed + mem.external,
    late: { p99: loop.percentile(99) / 1e6, max: loop.max / 1e6 },
    sockets: kinds.filter((k) => k === 'TCPSocketWrap').length,
    timers: kinds.filter((k) => k === 'Timeout').length,
  });
  if (m.fresh) {
    loop.reset();
    top = 0;
  }
  if (m.stop) process.emit('SIGTERM');
});
process.on('disconnect', () => process.exit(1)); // the drill is gone: leave nothing running
process.channel?.unref();

if (process.env.DRILL_OPTS) {
  const { collector } = await import('../../server/index.ts');
  const s = collector({
    dir: process.env.COLLECT_DIR,
    token: process.env.EXPORT_TOKEN,
    ...JSON.parse(process.env.DRILL_OPTS),
  });
  s.listen(Number(process.env.PORT), () => console.log('collector up'));
  process.on('SIGTERM', () => s.close(() => process.exit(0)));
} else await import('../../server/main.ts');
