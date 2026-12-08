// The Playgama catalog trailer: the one whose first six seconds play when a mouse rests on the game's
// tile. The catalog cuts those six seconds itself (`orig_length_h320_6so.mp4`, 568x320), so the
// trailer opens straight on the fight -- no cover, no countdown -- and the rest is more of the same:
//
//   npm run build:crazygames && node scripts/make_hover_trailer.mjs
//
// Every shot is a moment scripts/gag_hunt.ts found: a save, the tick the bot reaches it on, and what
// happens there. The bot plays the same race in the browser as headless, so `--at` lands on it.
// Each shot is filmed at 2560x1440 and the middle 1920x1080 of it kept: the race camera moved a third
// closer, which is what the dummies need at 320 px high, and the corner HUD left outside the cut.
//
// gag_hunt.ts's pan-combo races (div 1, ride 2) were tried and left out: the race camera sees the pan
// hits from too far back to read. Needs Chrome and ffmpeg. About two minutes.

import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const DIR = resolve(process.argv[2] ?? 'dist-cg');
const OUT = resolve('store/video/trailer_playgama_1920x1080.mp4');
const WORK = resolve('.trailer-frames/playgama');
const FPS = 30;
const COVER = 'store/covers/cover_landscape_1920x1080.png';
const COVER_SECONDS = 1.5;

const CAP = [
  { top: 6, steer: 6, hp: 1 },
  { top: 8, steer: 7, hp: 2 },
  { top: 10, steer: 8, hp: 3 },
];
// gag_hunt.ts's saves: a division, a season, a ride and a hat, and the race count the seed comes from
const save = (div, tier, vehicle, hat, races) =>
  JSON.stringify({
    div,
    tier,
    races,
    cash: 12000,
    up: CAP[tier],
    garage: { cur: vehicle, owned: [0, 1, 2, 3, 4, 5] },
    hat: { cur: hat, owned: [0, 1, 2, 3, 4, 5, 6] },
  });

const SHOTS = [
  // -- the six seconds the catalog plays on hover --
  // shopping cart on Rookie Meadow: grabs a bat, slaps a rival into a car, bats the next one off
  { at: 256, seconds: 3.2, save: save(0, 0, 1, 3, 15) },
  // the slap into the car again, from the roadside at half speed, the way the race's own replay shows it
  { at: 300, seconds: 3, cine: 1, speed: 0.5, save: save(0, 0, 1, 3, 15) },
  // -- the rest of the trailer --
  // a season on, the dust road: a bat KO, a rival into the wall, a speeding ticket...
  { at: 3215, seconds: 2.3, save: save(2, 1, 3, 5, 9) },
  // ...and further on in the same race the player slapped off, a rival into a car, a bowling strike
  { at: 3330, seconds: 2.7, save: save(2, 1, 3, 5, 9) },
  // sunset on the coast: riders going into the cars one after another
  { at: 2924, seconds: 3, save: save(4, 2, 5, 2, 19) },
];

const run = (cmd, args) =>
  new Promise((res, rej) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], shell: false });
    p.on('exit', (c) => (c === 0 ? res() : rej(new Error(`${cmd} exited ${c}`))));
  });

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
mkdirSync(resolve('store/video'), { recursive: true });

let start = 1;
for (const s of SHOTS) {
  await run(process.execPath, [
    'scripts/capture_trailer.mjs',
    DIR,
    '--frames',
    WORK,
    '--start',
    String(start),
    '--w',
    '2560',
    '--h',
    '1440',
    '--fps',
    String(FPS),
    '--seconds',
    String(s.seconds),
    '--at',
    String(s.at),
    ...(s.cine ? ['--cine', String(s.cine)] : []),
    ...(s.speed ? ['--speed', String(s.speed)] : []),
    '--save',
    s.save,
  ]);
  start += Math.round(FPS * s.seconds);
}

// the shots cut to their middle 1920x1080 (a little low: the fight is on the road, the sky is empty),
// then the cover held at the end
await run('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  '-framerate',
  String(FPS),
  '-i',
  join(WORK, '%05d.jpg'),
  '-loop',
  '1',
  '-framerate',
  String(FPS),
  '-t',
  String(COVER_SECONDS),
  '-i',
  resolve(COVER),
  '-filter_complex',
  '[0]crop=1920:1080:400:300,setsar=1[a];[1]scale=1920:1080,setsar=1,format=yuvj420p[b];[a][b]concat=n=2:v=1[v]',
  '-map',
  '[v]',
  '-c:v',
  'libx264',
  '-preset',
  'slow',
  '-crf',
  '20',
  '-pix_fmt',
  'yuv420p',
  '-profile:v',
  'high',
  '-r',
  String(FPS),
  '-an',
  '-movflags',
  '+faststart',
  OUT,
]);
const secs = (start - 1) / FPS + COVER_SECONDS;
console.log(`${OUT}  ${secs.toFixed(1)}s  ${(statSync(OUT).size / 1e6).toFixed(1)} MB`);
rmSync(WORK, { recursive: true, force: true });
