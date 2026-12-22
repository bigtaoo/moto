// What scripts/frametime/record.mjs measured (§3.3.165): frame times per screen, each long frame with what ran
// in it, and how the race camera moved -- freezes, lurches and frame-to-frame jumps in its speed, the hitstop's
// stall and the picture's catch-up after it.
// node scripts/frametime/read.mjs <ft.json> [long frame ms, default 28]
import { readFileSync } from 'node:fs';
const [file, minS = '28'] = process.argv.slice(2);
const MIN = Number(minS);
const d = JSON.parse(readFileSync(file, 'utf8'));
const { frames, loaf, res } = d.ft;
const p = d.profile;
const byId = new Map(p.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of p.nodes) for (const c of n.children || []) parent.set(c, n.id);
// sample times in ms on the page clock
let tUs = p.startTime;
const st = p.samples.map((id, i) => ((tUs += p.timeDeltas[i]), [tUs / 1000, id]));
const mk = st.find(([, id]) => byId.get(id).callFrame.functionName === '__ftMarker');
const off = mk ? mk[0] - d.mark : null;
console.log('offset', off?.toFixed(1), 'frames', frames.length, 'screens', d.screens.join(' > '));

const name = (n) => {
  const c = n.callFrame;
  return `${c.functionName || '(anon)'} ${c.url.split('/').pop()}:${c.lineNumber + 1}:${c.columnNumber + 1}`;
};
const stack = (id) => {
  const out = [];
  for (let x = id; x !== undefined; x = parent.get(x)) out.push(byId.get(x));
  return out;
};
function window_(a, b) {
  const self = new Map();
  const incl = new Map();
  let n = 0;
  for (const [t, id] of st) {
    const pt = t - off;
    if (pt < a || pt > b) continue;
    n++;
    const k = name(byId.get(id));
    self.set(k, (self.get(k) || 0) + 1);
    const seen = new Set();
    for (const s of stack(id)) {
      const kk = name(s);
      if (seen.has(kk)) continue;
      seen.add(kk);
      incl.set(kk, (incl.get(kk) || 0) + 1);
    }
  }
  const top = (m, k) =>
    [...m]
      .sort((x, y) => y[1] - x[1])
      .slice(0, k)
      .map(([k2, v]) => `${(v * 0.25) | 0}ms ${k2}`);
  return { n, self: top(self, 8), incl: top(incl, 14) };
}

// distribution per screen
const groups = new Map();
for (const [, dt, s] of frames) {
  if (!dt) continue;
  const g = groups.get(s) || [];
  g.push(dt);
  groups.set(s, g);
}
for (const [s, g] of groups) {
  const srt = [...g].sort((a, b) => a - b);
  const q = (x) => srt[Math.min(srt.length - 1, Math.floor(x * srt.length))];
  const over = (m) => g.filter((x) => x > m).length;
  console.log(
    `${s.padEnd(16)} n=${g.length} p50=${q(0.5)} p95=${q(0.95)} p99=${q(0.99)} max=${srt.at(-1)} >25:${over(25)} >34:${over(34)} >50:${over(50)} >100:${over(100)}`,
  );
}
const longs = frames.filter(([, dt]) => dt > MIN);
console.log(`\n${longs.length} frames over ${MIN} ms`);
for (const [t, dt, s] of longs) {
  const l = Array.isArray(loaf) ? loaf.find((e) => e.t <= t && e.t + e.d >= t - dt) : null;
  const scr = l
    ? l.scripts
        .map((x) => `${x.inv}(${x.type}) ${Math.round(x.d)}ms${x.layout ? ` lay${Math.round(x.layout)}` : ''}`)
        .join('; ')
    : '';
  console.log(
    `\n# t=${t} dt=${dt} ${s}${l ? ` loaf ${Math.round(l.d)}ms render ${Math.round(l.render)} style ${Math.round(l.style)} | ${scr}` : ''}`,
  );
  if (off !== null) {
    const w = window_(t - dt, t);
    console.log(`  samples ${w.n}; self: ${w.self.join(' | ')}`);
    console.log(`  incl: ${w.incl.join(' | ')}`);
  }
}
console.log(
  '\nres',
  res
    .filter((r) => r[0] > 3000)
    .map((r) => r.join(' '))
    .join('\n'),
);

// the race camera's ground speed per frame (m/s), against the median around it
const race = frames.filter((x) => x[2] === 'race' && x[1] > 0);
const v = race.map((x, i) => (i ? Math.abs(x[3] - race[i - 1][3]) / (x[1] / 1000) : 0));
let still = 0;
let fast = 0;
let behind = 0;
let maxLag = 0;
let inStill = 0;
const runs = [];
for (let i = 8; i < race.length - 8; i++) {
  const med = v.slice(i - 7, i + 8).sort((a, b) => a - b)[7];
  if (med < 3) continue; // standing at the start or down
  const r = v[i] / med;
  if (r < 0.15) {
    still++;
    inStill++;
  } else {
    if (inStill) runs.push(inStill);
    inStill = 0;
  }
  if (r > 1.35) fast++;
  if (race[i][5] > 0) behind++;
  maxLag = Math.max(maxLag, race[i][5]);
}
// frame-to-frame changes of speed against the race's usual speed, past the hitstop's own cut and dropped frames
const steps = [];
let base = 25;
for (let i = 2; i < race.length; i++) {
  if (race[i][1] > 20 || race[i - 1][1] > 20 || v[i] < 1 || v[i - 1] < 1) continue;
  const w = v
    .slice(Math.max(0, i - 90), i)
    .filter((s) => s > 5)
    .sort((a, b) => a - b);
  if (w.length > 20) base = w[w.length >> 1];
  if (base >= 8) steps.push(Math.abs(v[i] - v[i - 1]) / base);
}
steps.sort((a, b) => a - b);
const dur = race.length ? (race.at(-1)[0] - race[0][0]) / 1000 : 0;
console.log(
  `\nrace ${dur.toFixed(0)} s, ${race.length} frames: ${runs.length} freezes (${still} frames), faster than 1.35x ${fast} frames, ` +
    `behind the race ${behind} frames (most ${maxLag} ticks); speed steps over 0.3 of the usual ${steps.filter((s) => s > 0.3).length}, over 0.5 ${steps.filter((s) => s > 0.5).length}`,
);
