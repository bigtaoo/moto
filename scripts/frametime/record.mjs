// Real-clock frame timing of the built game, with a CPU profile (§3.3.165): every rAF frame's interval, the
// screen, the race camera's position and how far the picture is behind the race; long-animation-frame entries
// with their scripts. The bot plays (?bot) and presses on through the results. Run from the repo root with a
// relative dist (the smoke server compares paths): node scripts/frametime/record.mjs dist out.json 100 4 portrait
// Read the file with scripts/frametime/read.mjs.
// node scripts/frametime/record.mjs <dist> <out.json> <seconds> <cpu throttle> <portrait|desktop> [new|current]
import { writeFileSync } from 'node:fs';
import { Browser, sleep } from '../smoke/browser.mjs';
import { CURRENT } from '../smoke/shim.mjs';

const [dist, out, secs = '60', thr = '1', view = 'portrait', saveKind = 'new'] = process.argv.slice(2);
const V = view === 'portrait' ? { w: 384, h: 636, dsf: 2, mobile: true } : { w: 1280, h: 720, dsf: 1, mobile: false };
const KEY = 'dummy-brawl-v1';

const REC = (save) => `(() => {
  ${save ? `try { if (!sessionStorage.getItem('ft')) { localStorage.clear(); localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(save)}); sessionStorage.setItem('ft','1'); } } catch (e) {}` : ''}
  const F = (window.__ft = { frames: [], loaf: [], lt: [], res: [], marks: [] });
  const raf0 = window.requestAnimationFrame.bind(window);
  let last = 0;
  const tick = (t) => {
    const g = window.__game;
    let s = '';
    try { s = g ? g.state + (g.flow && g.flow.over ? ':' + g.flow.over : '') : 'boot'; } catch (e) { s = 'err'; }
    let cz = 0, cx = 0, lag = 0;
    try { const c = g.view.stage.camera.position; cz = Math.round(c.z * 1000) / 1000; cx = Math.round(c.x * 1000) / 1000; lag = g.live.tick - g.world.tick; } catch (e) {}
    F.frames.push([Math.round(t * 10) / 10, last ? Math.round((t - last) * 10) / 10 : 0, s, cz, cx, lag]);
    last = t;
    raf0(tick);
  };
  raf0(tick);
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) F.loaf.push({ t: e.startTime, d: e.duration, block: e.blockingDuration, render: e.renderStart ? e.renderStart - e.startTime : 0, style: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0, scripts: e.scripts.map((s) => ({ d: s.duration, inv: s.invoker, type: s.invokerType, fn: s.sourceFunctionName, url: (s.sourceURL || '').split('/').pop(), pos: s.sourceCharPosition, layout: s.forcedStyleAndLayoutDuration })) }); }).observe({ type: 'long-animation-frame', buffered: true });
  } catch (e) { F.loaf = 'unsupported'; }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) F.lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) F.res.push([Math.round(e.startTime), Math.round(e.responseEnd), e.name.split('/').pop()]); }).observe({ type: 'resource', buffered: true }); } catch (e) {}
})();`;

const b = new Browser(dist, V.w, V.h);
await b.start();
try {
  await b.cdp('Emulation.setDeviceMetricsOverride', {
    width: V.w,
    height: V.h,
    deviceScaleFactor: V.dsf,
    mobile: V.mobile,
  });
  if (V.mobile) await b.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await b.cdp('Emulation.setCPUThrottlingRate', { rate: Number(thr) });
  await b.cdp('Page.addScriptToEvaluateOnNewDocument', { source: REC(saveKind === 'current' ? CURRENT : null) });
  await b.cdp('Profiler.enable');
  await b.cdp('Profiler.setSamplingInterval', { interval: 250 });
  await b.cdp('Profiler.start');
  await b.cdp('Page.navigate', { url: `${b.origin}/?bot` });
  // align: a named busy loop at a known performance.now()
  await sleep(1500);
  const mark = await b.evaluate(
    `(() => { const t0 = performance.now(); (function __ftMarker() { const e = performance.now() + 40; while (performance.now() < e); })(); return t0; })()`,
  );
  const end = Date.now() + Number(secs) * 1000;
  const screens = [];
  while (Date.now() < end) {
    await sleep(500);
    const s = await b
      .evaluate(`window.__game ? __game.state + ':' + (__game.flow.over || '') : 'boot'`)
      .catch(() => 'x');
    if (screens.at(-1) !== s) screens.push(s);
    if (s.startsWith('results')) {
      await sleep(2500);
      await b
        .evaluate(
          `(document.querySelector('#results .again') || document.querySelector('#results .home') || {click(){}}).click()`,
        )
        .catch(() => 0);
    } else if (s.startsWith('title')) {
      await b.evaluate(`(document.querySelector('#title .primary') || {click(){}}).click()`).catch(() => 0);
    }
  }
  const { profile } = await b.cdp('Profiler.stop');
  const ft = await b.evaluate('window.__ft');
  const gl = await b
    .evaluate(
      `(() => { try { const r = __game.view.stage.renderer; return { programs: r.info.programs.length, geo: r.info.memory.geometries, tex: r.info.memory.textures, calls: r.info.render.calls, tris: r.info.render.triangles }; } catch (e) { return String(e); } })()`,
    )
    .catch((e) => String(e));
  const heap = await b.evaluate(
    'performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null',
  );
  writeFileSync(out, JSON.stringify({ V, thr, secs, mark, screens, ft, gl, heap, errors: b.errors, profile }));
  console.log(
    'screens',
    screens.join(' > '),
    'frames',
    ft.frames.length,
    'errors',
    b.errors.length,
    'gl',
    JSON.stringify(gl),
  );
} finally {
  await b.quit();
}
